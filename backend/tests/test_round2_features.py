# SNM3DPRINTING round 2: reviews, quotes, private design files, colour photos, order emails
import io
import os
import time
import uuid
from datetime import datetime, timezone

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@snm3dprinting.com", "password": "Admin@3D2026"}


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
CREATED = {"users": [], "orders": [], "quotes": [], "reviews": [], "files": [], "products": []}
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def _register(prefix="test_r2", email=None):
    s = requests.Session()
    email = email or f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    r = s.post(f"{API}/auth/register", json={"name": "TEST_R2 User", "email": email, "password": "secret123"})
    assert r.status_code == 200, r.text
    s.user = s.get(f"{API}/auth/me").json()
    CREATED["users"].append(s.user["user_id"])
    return s


def _paid_order(user, product_id, status="paid", email=None):
    oid = str(uuid.uuid4())
    mdb.orders.insert_one({"id": oid, "user_id": user["user_id"], "email": email or user["email"], "name": "TEST_R2",
                           "status": status, "payment_status": "paid", "total": 10.0, "subtotal": 10.0, "shipping": 0,
                           "items": [{"product_id": product_id, "name": "TEST item", "price": 10.0, "quantity": 1}],
                           "created_at": datetime.now(timezone.utc).isoformat()})
    CREATED["orders"].append(oid)
    return oid


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=ADMIN)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    return s


@pytest.fixture(scope="module")
def buyer():
    return _register()


@pytest.fixture(scope="module")
def other():
    return _register()


@pytest.fixture(scope="module")
def test_product(admin):
    r = admin.post(f"{API}/admin/products", json={"name": "TEST_R2 Product", "description": "x", "price": 12.5,
                                                   "category": "home-decor", "images": [], "stock": 5,
                                                   "colors": [{"name": "Red", "hex": "#FF0000", "image": "/api/files/x/red.png"},
                                                              {"name": "Blue", "hex": "#0000FF"}]})
    assert r.status_code in (200, 201), r.text
    pid = r.json()["id"]
    CREATED["products"].append(pid)
    return pid


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    s = requests.Session()
    if s.post(f"{API}/auth/login", json=ADMIN).status_code == 200:
        for pid in CREATED["products"]:
            s.delete(f"{API}/admin/products/{pid}")
    if CREATED["orders"]:
        mdb.orders.delete_many({"id": {"$in": CREATED["orders"]}})
    for uid in CREATED["users"]:
        mdb.orders.delete_many({"user_id": uid})
        mdb.payment_transactions.delete_many({"user_id": uid})
        mdb.quotes.delete_many({"user_id": uid})
        mdb.reviews.delete_many({"user_id": uid})
        mdb.files.delete_many({"uploaded_by": uid})
        mdb.user_sessions.delete_many({"user_id": uid})
        mdb.users.delete_one({"user_id": uid})


# --- Colour photos persisted on product
class TestColourPhotos:
    def test_colour_image_saved(self, test_product):
        p = requests.get(f"{API}/products/{test_product}").json()
        red = next(c for c in p["colors"] if c["name"] == "Red")
        assert red["image"] == "/api/files/x/red.png"

    def test_checkout_line_uses_colour_image(self, buyer, test_product):
        r = buyer.post(f"{API}/checkout", json={"items": [{"product_id": test_product, "color": "Red", "quantity": 1}], "origin_url": BASE_URL, "postcode": "2000"})
        assert r.status_code == 200, r.text
        o = mdb.orders.find_one({"id": r.json()["order_id"]})
        assert o["items"][0]["image"] == "/api/files/x/red.png"
        assert o["items"][0]["color"] == "Red"


# --- Reviews
class TestReviews:
    def test_non_buyer_cannot_review(self, buyer, test_product):
        r = buyer.get(f"{API}/products/{test_product}/reviews")
        assert r.status_code == 200 and r.json()["can_review"] is False
        r = buyer.post(f"{API}/products/{test_product}/reviews", json={"rating": 5, "comment": "nope"})
        assert r.status_code == 403

    def test_anon_list_and_post(self, test_product):
        r = requests.get(f"{API}/products/{test_product}/reviews")
        assert r.status_code == 200 and r.json()["can_review"] is False
        assert requests.post(f"{API}/products/{test_product}/reviews", json={"rating": 5}).status_code == 401

    def test_pending_order_not_eligible(self, other, test_product):
        _paid_order(other.user, test_product, status="pending_payment")
        assert other.post(f"{API}/products/{test_product}/reviews", json={"rating": 4}).status_code == 403

    def test_buyer_review_flow(self, buyer, admin, test_product):
        _paid_order(buyer.user, test_product, status="shipped")
        assert buyer.get(f"{API}/products/{test_product}/reviews").json()["can_review"] is True
        up = buyer.post(f"{API}/uploads/review", files={"file": ("print.png", io.BytesIO(PNG), "image/png")})
        assert up.status_code == 200, up.text
        img = up.json()["url"]
        assert requests.get(f"{BASE_URL}{img}").status_code == 200  # review photos public
        bad = buyer.post(f"{API}/products/{test_product}/reviews", json={"rating": 5, "images": ["https://evil.com/x.png"]})
        assert bad.status_code == 400
        assert buyer.post(f"{API}/products/{test_product}/reviews", json={"rating": 6}).status_code == 422
        r = buyer.post(f"{API}/products/{test_product}/reviews", json={"rating": 4, "comment": "TEST_R2 great", "images": [img]})
        assert r.status_code == 200, r.text
        rev = r.json()
        assert rev["rating"] == 4 and rev["images"] == [img] and "user_id" not in rev
        p = requests.get(f"{API}/products/{test_product}").json()
        assert p["rating_avg"] == 4 and p["rating_count"] == 1
        lst = buyer.get(f"{API}/products/{test_product}/reviews").json()
        assert lst["can_review"] is False and lst["reviews"][0]["id"] == rev["id"]
        assert buyer.post(f"{API}/products/{test_product}/reviews", json={"rating": 3}).status_code == 400
        # admin delete
        assert buyer.delete(f"{API}/admin/reviews/{rev['id']}").status_code == 403
        assert admin.delete(f"{API}/admin/reviews/{rev['id']}").status_code == 200
        assert admin.delete(f"{API}/admin/reviews/{rev['id']}").status_code == 404
        p = requests.get(f"{API}/products/{test_product}").json()
        assert p["rating_count"] == 0

    def test_review_unknown_product(self, buyer):
        assert buyer.post(f"{API}/products/nope-{uuid.uuid4()}/reviews", json={"rating": 4}).status_code == 404


# --- Design uploads and quotes
class TestQuotes:
    def test_design_upload_privacy(self, buyer, other, admin):
        assert buyer.post(f"{API}/uploads/design", files={"file": ("x.exe", io.BytesIO(b"MZ"), "application/octet-stream")}).status_code == 400
        assert requests.post(f"{API}/uploads/design", files={"file": ("a.stl", io.BytesIO(b"solid a"), "model/stl")}).status_code == 401
        up = buyer.post(f"{API}/uploads/design", files={"file": ("part.stl", io.BytesIO(b"solid test\nendsolid"), "model/stl")})
        assert up.status_code == 200, up.text
        url = up.json()["url"]
        assert requests.get(f"{BASE_URL}{url}").status_code == 401
        assert other.get(f"{BASE_URL}{url}").status_code == 403
        own = buyer.get(f"{BASE_URL}{url}")
        assert own.status_code == 200 and b"solid test" in own.content
        assert "attachment" in own.headers.get("content-disposition", "")
        assert admin.get(f"{BASE_URL}{url}").status_code == 200
        buyer.design = up.json()

    def test_quote_with_foreign_file_rejected(self, buyer, other):
        r = other.post(f"{API}/quotes", json={"description": "steal file", "files": [buyer.design], "origin_url": BASE_URL})
        assert r.status_code == 400

    def test_quote_validation(self, buyer):
        assert buyer.post(f"{API}/quotes", json={"description": "x", "files": [buyer.design], "origin_url": BASE_URL}).status_code == 422
        assert buyer.post(f"{API}/quotes", json={"description": "valid desc", "files": [], "origin_url": BASE_URL}).status_code == 422
        assert requests.post(f"{API}/quotes", json={"description": "valid desc", "files": [buyer.design], "origin_url": BASE_URL}).status_code == 401

    def test_quote_full_flow(self, buyer, other, admin):
        r = buyer.post(f"{API}/quotes", json={"description": "TEST_R2 please print my bracket", "files": [buyer.design],
                                               "color": "Black", "quantity": 3, "origin_url": BASE_URL})
        assert r.status_code == 200, r.text
        q = r.json()
        assert q["status"] == "pending" and q["quantity"] == 3 and "_id" not in q
        mine = buyer.get(f"{API}/quotes/mine").json()
        assert any(x["id"] == q["id"] for x in mine)
        assert other.get(f"{API}/quotes/mine").json() == [] or all(x["id"] != q["id"] for x in other.get(f"{API}/quotes/mine").json())
        assert buyer.get(f"{API}/admin/quotes").status_code == 403
        assert any(x["id"] == q["id"] for x in admin.get(f"{API}/admin/quotes").json())
        # pay before quoted
        assert buyer.post(f"{API}/quotes/{q['id']}/checkout", json={"origin_url": BASE_URL}).status_code == 400
        # quoted without price
        assert admin.patch(f"{API}/admin/quotes/{q['id']}", json={"status": "quoted"}).status_code == 400
        assert admin.patch(f"{API}/admin/quotes/{q['id']}", json={"status": "bogus"}).status_code == 422
        assert buyer.patch(f"{API}/admin/quotes/{q['id']}", json={"status": "quoted", "quote_price": 1}).status_code == 403
        assert admin.patch(f"{API}/admin/quotes/nope", json={"status": "declined"}).status_code == 404
        r = admin.patch(f"{API}/admin/quotes/{q['id']}", json={"status": "quoted", "quote_price": 45.5, "admin_message": "TEST_R2 ok"})
        assert r.status_code == 200 and r.json()["status"] == "quoted" and r.json()["quote_price"] == 45.5
        mine = next(x for x in buyer.get(f"{API}/quotes/mine").json() if x["id"] == q["id"])
        assert mine["quote_price"] == 45.5 and mine["admin_message"] == "TEST_R2 ok"
        # other user cannot pay
        assert other.post(f"{API}/quotes/{q['id']}/checkout", json={"origin_url": BASE_URL}).status_code == 404
        r = buyer.post(f"{API}/quotes/{q['id']}/checkout", json={"origin_url": BASE_URL})
        assert r.status_code == 200, r.text
        assert "checkout.stripe.com" in r.json()["checkout_url"]
        o = mdb.orders.find_one({"id": r.json()["order_id"]})
        assert o["quote_id"] == q["id"] and o["total"] == 45.5 and o["shipping"] == 0
        # decline
        d = admin.patch(f"{API}/admin/quotes/{q['id']}", json={"status": "declined", "admin_message": "no"})
        assert d.status_code == 200 and d.json()["status"] == "declined" and d.json()["quote_price"] is None
        assert buyer.post(f"{API}/quotes/{q['id']}/checkout", json={"origin_url": BASE_URL}).status_code == 400


# --- Shipped email (delivered@resend.dev test inbox)
class TestEmails:
    def test_shipped_email_sent(self, admin, test_product):
        s = _register(email=f"delivered+r2{uuid.uuid4().hex[:6]}@resend.dev")
        oid = _paid_order(s.user, test_product)
        r = admin.patch(f"{API}/admin/orders/{oid}", json={"status": "shipped"})
        assert r.status_code == 200 and r.json()["status"] == "shipped"
        for _ in range(15):
            time.sleep(1)
            o = mdb.orders.find_one({"id": oid})
            if o.get("shipped_email_id"):
                break
        assert o.get("shipped_email_id"), "shipped_email_id not set"
        first = o["shipped_email_id"]
        # re-setting shipped must not resend
        admin.patch(f"{API}/admin/orders/{oid}", json={"status": "shipped"})
        time.sleep(3)
        assert mdb.orders.find_one({"id": oid})["shipped_email_id"] == first
