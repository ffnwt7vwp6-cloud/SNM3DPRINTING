# SNM3DPRINTING round 6: Shipping by postcode (Australia Post zones), checkout shipping, admin shipping, print_days
import os
import uuid

import pytest
import requests
import stripe
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@snm3dprinting.com", "password": "Admin@3D2026"}
PHONE = "8bb1854b-09c2-4196-89c1-af394ad46a96"  # A$19
MECH = "5c3741f0-ccca-427b-ba15-d07fff1917bc"   # A$79


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
stripe.api_key = _env("STRIPE_SECRET_KEY")
CREATED = {"users": [], "products": []}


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
    r = s.post(f"{API}/auth/register", json={"name": "TEST_R6 User", "email": f"delivered+r6{uuid.uuid4().hex[:6]}@resend.dev", "password": "secret123"})
    assert r.status_code == 200, r.text
    CREATED["users"].append(s.get(f"{API}/auth/me").json()["user_id"])
    return s


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    had_shipping = mdb.settings.find_one({"id": "shipping"}, {"_id": 0})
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
        mdb.user_sessions.delete_many({"user_id": uid})
    for pid in CREATED["products"]:
        mdb.products.delete_one({"id": pid})
    if had_shipping is None:
        mdb.settings.delete_one({"id": "shipping"})


# --- Public quote: Australia Post zone spot checks ---
SPOT = [("2000", "Metro", 9.95), ("2650", "Regional", 12.95), ("3000", "Metro", 9.95), ("3350", "Regional", 12.95),
        ("4000", "Metro", 9.95), ("4870", "Remote, WA, NT & TAS", 16.95), ("5000", "Metro", 9.95), ("5300", "Regional", 12.95),
        ("6000", "Metro", 9.95), ("6725", "Remote, WA, NT & TAS", 16.95), ("7000", "Remote, WA, NT & TAS", 16.95),
        ("0820", "Remote, WA, NT & TAS", 16.95), ("2899", "Islands (Norfolk, Christmas & Cocos)", 24.95),
        ("6798", "Islands (Norfolk, Christmas & Cocos)", 24.95), ("2600", "Regional", 12.95), ("0200", "Regional", 12.95),
        ("2618", "Regional", 12.95), ("2880", "Regional", 12.95), ("5760", "Other Australian postcodes", 24.95),
        ("7151", "Other Australian postcodes", 24.95), ("2890", "Metro", 9.95), ("2648", "Regional", 12.95)]


@pytest.mark.parametrize("pc,zone,rate", SPOT)
def test_quote_spot(pc, zone, rate):
    r = requests.get(f"{API}/shipping/quote", params={"postcode": pc, "subtotal": 20})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["postcode"] == pc and d["zone"] == zone and d["rate"] == rate
    assert d["free"] is False and d["shipping"] == rate


def test_quote_free_over_80():
    for sub in (80, 120.5):
        d = requests.get(f"{API}/shipping/quote", params={"postcode": "6725", "subtotal": sub}).json()
        assert d["free"] is True and d["shipping"] == 0 and d["rate"] == 16.95
    d = requests.get(f"{API}/shipping/quote", params={"postcode": "6725", "subtotal": 79.99}).json()
    assert d["free"] is False and d["shipping"] == 16.95


@pytest.mark.parametrize("pc", ["200", "20000", "abcd", "", "20a0", " "])
def test_quote_bad_postcode(pc):
    r = requests.get(f"{API}/shipping/quote", params={"postcode": pc, "subtotal": 10})
    assert r.status_code == 400
    assert r.json()["detail"] == "Enter a valid 4-digit Australian postcode"


# --- Checkout with shipping ---
def _co(s, items, **kw):
    return s.post(f"{API}/checkout", json={"items": items, "origin_url": BASE_URL, **kw})


def _sess(sid):
    return stripe.checkout.Session.retrieve(sid, expand=["shipping_options.shipping_rate"])


def test_checkout_requires_postcode_under_80(customer):
    r = _co(customer, [{"product_id": PHONE, "quantity": 1}])
    assert r.status_code == 400 and r.json()["detail"] == "Enter your postcode to calculate shipping"
    r = _co(customer, [{"product_id": PHONE, "quantity": 1}], postcode="12")
    assert r.status_code == 400 and "4-digit" in r.json()["detail"]


def test_checkout_metro_and_remote(customer):
    for pc, zone, rate in [("2000", "Metro", 9.95), ("6725", "Remote, WA, NT & TAS", 16.95)]:
        r = _co(customer, [{"product_id": PHONE, "quantity": 2}], postcode=pc)
        assert r.status_code == 200, r.text
        d = r.json()
        s = _sess(d["session_id"])
        opt = s.shipping_options[0].shipping_rate
        assert opt.display_name == f"Shipping to {pc} - {zone}"
        assert opt.fixed_amount.amount == int(round(rate * 100))
        o = mdb.orders.find_one({"id": d["order_id"]}, {"_id": 0})
        assert o["shipping"] == rate and o["shipping_postcode"] == pc and o["shipping_zone"] == zone
        assert o["total"] == round(38 + rate, 2)


def test_checkout_over_80_free(customer):
    r = _co(customer, [{"product_id": MECH, "quantity": 1}, {"product_id": PHONE, "quantity": 1}])
    assert r.status_code == 200, r.text
    d = r.json()
    opt = _sess(d["session_id"]).shipping_options[0].shipping_rate
    assert opt.display_name == "Free shipping" and opt.fixed_amount.amount == 0
    o = mdb.orders.find_one({"id": d["order_id"]}, {"_id": 0})
    assert o["shipping"] == 0 and o["total"] == 98
    # with a postcode over 80 still free, zone stored
    r = _co(customer, [{"product_id": MECH, "quantity": 1}, {"product_id": PHONE, "quantity": 1}], postcode="7000")
    assert r.status_code == 200
    o = mdb.orders.find_one({"id": r.json()["order_id"]}, {"_id": 0})
    assert o["shipping"] == 0 and o["shipping_postcode"] == "7000"


def test_checkout_with_promo_and_shipping(admin, customer):
    code = f"TESTR6{uuid.uuid4().hex[:4].upper()}"
    r = admin.post(f"{API}/admin/promos", json={"code": code, "kind": "percent", "value": 10, "active": True})
    if r.status_code not in (200, 201):
        pytest.skip(f"promo create failed {r.status_code} {r.text}")
    try:
        r = _co(customer, [{"product_id": PHONE, "quantity": 2}], postcode="2650", promo_code=code)
        assert r.status_code == 200, r.text
        o = mdb.orders.find_one({"id": r.json()["order_id"]}, {"_id": 0})
        assert o["discount"] == 3.8 and o["shipping"] == 12.95
        assert o["total"] == round(38 - 3.8 + 12.95, 2)
    finally:
        mdb.orders.update_many({"promo_code": code, "user_id": {"$in": CREATED["users"]}}, {"$set": {"promo_code": None}})
        mdb.promo_codes.delete_one({"code": code})


# --- Admin shipping ---
def test_admin_shipping_auth(customer):
    assert requests.get(f"{API}/admin/shipping").status_code in (401, 403)
    assert customer.get(f"{API}/admin/shipping").status_code in (401, 403)
    assert customer.get(f"{API}/admin/shipping/defaults").status_code in (401, 403)
    assert customer.put(f"{API}/admin/shipping", json={"fallback_rate": 1, "zones": []}).status_code in (401, 403)


def test_admin_shipping_get_defaults(admin):
    d = admin.get(f"{API}/admin/shipping/defaults").json()
    assert d["fallback_rate"] == 24.95 and [z["name"] for z in d["zones"]][0] == "Metro"
    assert len(d["zones"]) == 4
    cur = admin.get(f"{API}/admin/shipping").json()
    assert "_id" not in cur and len(cur["zones"]) >= 1


def test_admin_shipping_put_and_quote_uses_it(admin):
    defaults = admin.get(f"{API}/admin/shipping/defaults").json()
    body = {"fallback_rate": 30, "zones": [{**z} for z in defaults["zones"]]}
    body["zones"][0]["rate"] = 11.5
    for z in body["zones"]:
        z.pop("id", None)
    r = admin.put(f"{API}/admin/shipping", json=body)
    assert r.status_code == 200, r.text
    assert r.json()["zones"][0]["rate"] == 11.5
    assert requests.get(f"{API}/shipping/quote", params={"postcode": "2000"}).json()["rate"] == 11.5
    assert requests.get(f"{API}/shipping/quote", params={"postcode": "5760"}).json()["rate"] == 30
    # invalid
    bad = {"fallback_rate": 10, "zones": [{"name": "X", "rate": 5, "ranges": [[3000, 2000]]}]}
    assert admin.put(f"{API}/admin/shipping", json=bad).status_code == 422
    bad = {"fallback_rate": 10, "zones": [{"name": "X", "rate": 5, "ranges": [[1, 2, 3]]}]}
    assert admin.put(f"{API}/admin/shipping", json=bad).status_code == 422
    bad = {"fallback_rate": -1, "zones": []}
    assert admin.put(f"{API}/admin/shipping", json=bad).status_code == 422
    # restore defaults
    r = admin.put(f"{API}/admin/shipping", json={"fallback_rate": defaults["fallback_rate"], "zones": defaults["zones"]})
    assert r.status_code == 200
    assert requests.get(f"{API}/shipping/quote", params={"postcode": "2000"}).json()["rate"] == 9.95


# --- print_days ---
def test_product_print_days(admin):
    base = {"name": "TEST_R6 Print", "description": "x", "price": 10, "category": "home-decor", "stock": 5}
    r = admin.post(f"{API}/admin/products", json=base)
    assert r.status_code in (200, 201), r.text
    p = r.json()
    CREATED["products"].append(p["id"])
    assert p.get("print_days") == 2
    r = admin.put(f"{API}/admin/products/{p['id']}", json={**base, "print_days": 5})
    assert r.status_code == 200 and r.json()["print_days"] == 5
    assert requests.get(f"{API}/products/{p['id']}").json()["print_days"] == 5
    for bad in (0, 31, -2):
        assert admin.put(f"{API}/admin/products/{p['id']}", json={**base, "print_days": bad}).status_code == 422
