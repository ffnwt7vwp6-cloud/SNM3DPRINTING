# SNM3DPRINTING round 5: Terms & conditions API, sold-out products/colours, AU-only shipping, Apple Pay (no PM restriction)
import os
import uuid

import pytest
import requests
import stripe
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@snm3dprinting.com", "password": "Admin@3D2026"}


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
stripe.api_key = _env("STRIPE_SECRET_KEY")
CREATED = {"users": [], "products": [], "orders": []}
COLORS = [{"name": "Red", "hex": "#FF0000"}, {"name": "Blue", "hex": "#0000FF"}, {"name": "Green", "hex": "#00FF00"}]


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=ADMIN)
    if r.status_code != 200:
        pytest.skip("admin login failed")
    return s


@pytest.fixture(scope="module")
def customer():
    s = requests.Session()
    r = s.post(f"{API}/auth/register", json={"name": "TEST_R5 User", "email": f"delivered+r5{uuid.uuid4().hex[:6]}@resend.dev", "password": "secret123"})
    assert r.status_code == 200, r.text
    CREATED["users"].append(s.get(f"{API}/auth/me").json()["user_id"])
    return s


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    before = mdb.settings.find_one({"id": "store"}, {"_id": 0}) or {}
    yield
    for o in mdb.orders.find({"user_id": {"$in": CREATED["users"]}}, {"_id": 0, "session_id": 1}):
        try:
            stripe.checkout.Session.expire(o["session_id"])
        except Exception:
            pass
        mdb.payment_transactions.delete_many({"session_id": o["session_id"]})
    mdb.orders.delete_many({"user_id": {"$in": CREATED["users"]}})
    for uid in CREATED["users"]:
        mdb.users.delete_one({"user_id": uid})
    for pid in CREATED["products"]:
        mdb.products.delete_one({"id": pid})
    # restore terms
    if "terms_text" not in before:
        mdb.settings.update_one({"id": "store"}, {"$unset": {"terms_text": "", "terms_updated_at": ""}})
    else:
        mdb.settings.update_one({"id": "store"}, {"$set": {"terms_text": before["terms_text"], "terms_updated_at": before.get("terms_updated_at")}})


def _product(admin, **kw):
    body = {"name": f"TEST_R5 {uuid.uuid4().hex[:5]}", "price": 12.5, "category": "gadgets", "colors": COLORS, "stock": 25, **kw}
    r = admin.post(f"{API}/admin/products", json=body)
    assert r.status_code == 200, r.text
    CREATED["products"].append(r.json()["id"])
    return r.json()


def _checkout(s, pid, color=None):
    item = {"product_id": pid, "quantity": 1}
    if color:
        item["color"] = color
    return s.post(f"{API}/checkout", json={"items": [item], "origin_url": BASE_URL, "postcode": "2000"})


# --- Terms ---
class TestTerms:
    def test_public_default_terms(self):
        r = requests.get(f"{API}/terms")
        assert r.status_code == 200
        d = r.json()
        assert set(d) >= {"text", "updated_at"}
        t = d["text"]
        for s in ["## ", "Australian Consumer Law", "Australia", "Apple Pay", "sold out", "[", "6"]:
            assert s.lower() in t.lower(), s

    def test_put_terms_requires_admin(self, customer):
        assert requests.put(f"{API}/admin/terms", json={"text": "x" * 30}).status_code == 401
        assert customer.put(f"{API}/admin/terms", json={"text": "x" * 30}).status_code == 403

    def test_put_terms_min_length(self, admin):
        assert admin.put(f"{API}/admin/terms", json={"text": "short"}).status_code == 422

    def test_put_terms_persist(self, admin):
        txt = "## TEST_R5 Heading\nTEST_R5 body text for terms updates."
        r = admin.put(f"{API}/admin/terms", json={"text": txt + "   "})
        assert r.status_code == 200
        assert r.json()["text"] == txt and r.json()["updated_at"]
        g = requests.get(f"{API}/terms").json()
        assert g["text"] == txt and g["updated_at"]


# --- Sold out ---
class TestSoldOut:
    def test_create_persists_sold_out_flags(self, admin):
        p = _product(admin, colors=[{**COLORS[0], "sold_out": True}, COLORS[1]], sold_out=False)
        g = requests.get(f"{API}/products/{p['id']}").json()
        assert g["colors"][0]["sold_out"] is True and g["colors"][1]["sold_out"] is False
        assert g["sold_out"] is False

    def test_update_whole_product_sold_out(self, admin, customer):
        p = _product(admin)
        body = {k: p[k] for k in ["name", "description", "price", "category", "images", "colors", "stock", "featured", "allow_custom_note"] if k in p}
        r = admin.put(f"{API}/admin/products/{p['id']}", json={**body, "sold_out": True})
        assert r.status_code == 200, r.text
        assert requests.get(f"{API}/products/{p['id']}").json()["sold_out"] is True
        r = _checkout(customer, p["id"], "Red")
        assert r.status_code == 400 and r.json()["detail"] == f"{p['name']} is sold out"

    def test_sold_out_colour_refused(self, admin, customer):
        p = _product(admin, colors=[{**COLORS[0], "sold_out": True}, COLORS[1]])
        r = _checkout(customer, p["id"], "Red")
        assert r.status_code == 400
        assert r.json()["detail"] == f"{p['name']} in Red is sold out - please pick another colour"

    def test_all_colours_sold_out_refused(self, admin, customer):
        p = _product(admin, colors=[{**c, "sold_out": True} for c in COLORS])
        r = _checkout(customer, p["id"], "Blue")
        assert r.status_code == 400 and r.json()["detail"] == f"{p['name']} is sold out"

    def test_stock_zero_refused(self, admin, customer):
        p = _product(admin, stock=0)
        r = _checkout(customer, p["id"], "Blue")
        assert r.status_code == 400

    def test_no_colour_picks_first_available(self, admin, customer):
        p = _product(admin, colors=[{**COLORS[0], "sold_out": True}, COLORS[1], COLORS[2]])
        r = _checkout(customer, p["id"])
        assert r.status_code == 200, r.text
        o = mdb.orders.find_one({"id": r.json()["order_id"]}, {"_id": 0})
        assert o["items"][0]["color"] == "Blue"


# --- Stripe session: AU only shipping, no payment_method_types restriction ---
class TestStripeSession:
    def test_session_au_only_and_card(self, customer):
        r = _checkout(customer, "8bb1854b-09c2-4196-89c1-af394ad46a96", "Stealth Black")
        assert r.status_code == 200, r.text
        s = stripe.checkout.Session.retrieve(r.json()["session_id"])
        assert list(s.shipping_address_collection.allowed_countries) == ["AU"]
        assert "card" in list(s.payment_method_types)
        assert s.currency == "aud"
