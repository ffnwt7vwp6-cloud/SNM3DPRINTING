# SNM3DPRINTING round 3: quote alerts (settings), discount codes, order tracking, wishlist
import glob
import io
import os
import time
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import requests
import stripe
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@snm3dprinting.com", "password": "Admin@3D2026"}
OWNER = "massimofasulo10@gmail.com"
SAFE_ALERT = "delivered@resend.dev"


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
stripe.api_key = _env("STRIPE_SECRET_KEY")
CREATED = {"users": [], "orders": [], "promos": []}
PRODUCT_ID = "8bb1854b-09c2-4196-89c1-af394ad46a96"  # Prism Phone Stand A$19
PRODUCT2_ID = "5e76a721-42b8-469e-8ef2-fb9c2d573c3d"  # Helix Vase A$39


def _email_log_lines():
    out = []
    for f in glob.glob("/var/log/supervisor/backend.*.log"):
        out += [line for line in open(f, errors="ignore") if "email/send" in line]
    return out


def _register(tag="r3"):
    s = requests.Session()
    email = f"delivered+{tag}{uuid.uuid4().hex[:6]}@resend.dev"
    r = s.post(f"{API}/auth/register", json={"name": "TEST_R3 User", "email": email, "password": "secret123"})
    assert r.status_code == 200, r.text
    s.user = s.get(f"{API}/auth/me").json()
    CREATED["users"].append(s.user["user_id"])
    return s


def _paid_order(user, status="paid"):
    oid = str(uuid.uuid4())
    mdb.orders.insert_one({"id": oid, "user_id": user["user_id"], "email": user["email"], "name": "TEST_R3",
                           "status": status, "payment_status": "paid", "total": 19.0, "subtotal": 19.0, "shipping": 0,
                           "items": [{"product_id": PRODUCT_ID, "name": "TEST item", "price": 19.0, "quantity": 1}],
                           "created_at": datetime.now(timezone.utc).isoformat()})
    CREATED["orders"].append(oid)
    return oid


def _promo(admin, **kw):
    body = {"code": f"TEST{uuid.uuid4().hex[:6]}", "kind": "percent", "value": 10, **kw}
    r = admin.post(f"{API}/admin/promos", json=body)
    assert r.status_code == 200, r.text
    CREATED["promos"].append(r.json()["id"])
    return r.json()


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


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    s = requests.Session()
    if s.post(f"{API}/auth/login", json=ADMIN).status_code == 200:
        for pid in CREATED["promos"]:
            s.delete(f"{API}/admin/promos/{pid}")
        s.put(f"{API}/admin/settings", json={"notify_email": OWNER})
    if CREATED["orders"]:
        mdb.orders.delete_many({"id": {"$in": CREATED["orders"]}})
    for uid in CREATED["users"]:
        mdb.orders.delete_many({"user_id": uid})
        mdb.payment_transactions.delete_many({"user_id": uid})
        mdb.quotes.delete_many({"user_id": uid})
        mdb.files.delete_many({"uploaded_by": uid})
        mdb.user_sessions.delete_many({"user_id": uid})
        mdb.users.delete_one({"user_id": uid})


def _quote(s):
    up = s.post(f"{API}/uploads/design", files={"file": ("part.stl", io.BytesIO(b"solid t\nendsolid"), "model/stl")})
    assert up.status_code == 200, up.text
    r = s.post(f"{API}/quotes", json={"description": "TEST_R3 quote alert check", "files": [up.json()],
                                       "quantity": 2, "color": "Red", "origin_url": BASE_URL})
    assert r.status_code == 200, r.text
    return r.json()


# --- Quote alerts / settings
class TestAlertSettings:
    def test_settings_auth(self, buyer):
        assert requests.get(f"{API}/admin/settings").status_code == 401
        assert buyer.get(f"{API}/admin/settings").status_code == 403
        assert buyer.put(f"{API}/admin/settings", json={"notify_email": "x@y.com"}).status_code == 403

    def test_settings_prefilled_owner(self, admin):
        r = admin.get(f"{API}/admin/settings")
        assert r.status_code == 200 and r.json()["notify_email"] == OWNER and "_id" not in r.json()

    def test_single_real_owner_alert(self, buyer):
        before = len(_email_log_lines())
        _quote(buyer)
        for _ in range(15):
            time.sleep(1)
            lines = _email_log_lines()[before:]
            if lines:
                break
        assert lines and "202" in lines[0], f"no email POST 202 after quote: {lines}"

    def test_invalid_email_rejected(self, admin):
        assert admin.put(f"{API}/admin/settings", json={"notify_email": "not-an-email"}).status_code == 422

    def test_alerts_off_then_safe_address(self, admin, buyer):
        time.sleep(3)
        r = admin.put(f"{API}/admin/settings", json={"notify_email": None})
        assert r.status_code == 200 and r.json()["notify_email"] is None
        before = len(_email_log_lines())
        _quote(buyer)
        time.sleep(4)
        assert len(_email_log_lines()) == before, "email sent while alerts off"
        r = admin.put(f"{API}/admin/settings", json={"notify_email": SAFE_ALERT})
        assert r.status_code == 200 and r.json()["notify_email"] == SAFE_ALERT
        assert admin.get(f"{API}/admin/settings").json()["notify_email"] == SAFE_ALERT


# --- Discount codes
class TestPromos:
    def test_admin_only(self, buyer):
        assert buyer.get(f"{API}/admin/promos").status_code == 403
        assert buyer.post(f"{API}/admin/promos", json={"code": "HACK10", "kind": "percent", "value": 10}).status_code == 403

    def test_create_uppercase_unique_and_rules(self, admin):
        p = _promo(admin, code=f"test{uuid.uuid4().hex[:5]}")
        assert p["code"] == p["code"].upper() and p["uses"] == 0 and p["active"] is True
        assert any(x["id"] == p["id"] for x in admin.get(f"{API}/admin/promos").json())
        assert admin.post(f"{API}/admin/promos", json={"code": p["code"].lower(), "kind": "fixed", "value": 5}).status_code == 400
        assert admin.post(f"{API}/admin/promos", json={"code": "TESTPCT", "kind": "percent", "value": 150}).status_code == 400
        assert admin.post(f"{API}/admin/promos", json={"code": "bad code!", "kind": "percent", "value": 5}).status_code == 422
        assert admin.post(f"{API}/admin/promos", json={"code": "TESTZERO", "kind": "percent", "value": 0}).status_code == 422

    def test_validate_ok_and_guest(self, admin, buyer):
        p = _promo(admin, value=20)
        assert requests.post(f"{API}/promo/validate", json={"code": p["code"], "subtotal": 50}).status_code == 401
        r = buyer.post(f"{API}/promo/validate", json={"code": p["code"].lower(), "subtotal": 50})
        assert r.status_code == 200 and r.json()["discount"] == 10.0 and r.json()["code"] == p["code"]
        f = _promo(admin, kind="fixed", value=100)
        assert buyer.post(f"{API}/promo/validate", json={"code": f["code"], "subtotal": 30}).json()["discount"] == 30.0

    def test_validate_errors(self, admin, buyer):
        def err(code, sub=50):
            r = buyer.post(f"{API}/promo/validate", json={"code": code, "subtotal": sub})
            assert r.status_code == 400, r.text
            return r.json()["detail"]
        assert "valid" in err("NOPE_NOT_REAL")
        p = _promo(admin)
        assert admin.patch(f"{API}/admin/promos/{p['id']}", json={"active": False}).json()["active"] is False
        assert "valid" in err(p["code"])
        yday = (datetime.now(timezone.utc) - timedelta(days=1)).date().isoformat()
        assert "expired" in err(_promo(admin, expires_at=yday)["code"])
        today = datetime.now(timezone.utc).date().isoformat()
        assert buyer.post(f"{API}/promo/validate", json={"code": _promo(admin, expires_at=today)["code"], "subtotal": 50}).status_code == 200
        assert "Spend at least" in err(_promo(admin, min_subtotal=60)["code"], 50)
        m = _promo(admin, max_uses=1)
        mdb.promo_codes.update_one({"id": m["id"]}, {"$set": {"uses": 1, "claimed": 1}})
        assert "fully used" in err(m["code"])

    def test_first_order_only(self, admin):
        s = _register("r3fo")
        p = _promo(admin, first_order_only=True)
        assert s.post(f"{API}/promo/validate", json={"code": p["code"], "subtotal": 40}).status_code == 200
        _paid_order(s.user)
        r = s.post(f"{API}/promo/validate", json={"code": p["code"], "subtotal": 40})
        assert r.status_code == 400 and "first order" in r.json()["detail"]

    def test_checkout_with_promo(self, admin, buyer):
        p = _promo(admin, value=25)
        r = buyer.post(f"{API}/checkout", json={"items": [{"product_id": PRODUCT2_ID, "quantity": 2}],
                                                "origin_url": BASE_URL, "postcode": "2000", "promo_code": p["code"].lower()})
        assert r.status_code == 200, r.text
        o = mdb.orders.find_one({"id": r.json()["order_id"]})
        assert o["subtotal"] == 78.0 and o["discount"] == 19.5 and o["promo_code"] == p["code"]
        assert o["shipping"] == 9.95 and o["total"] == round(78 - 19.5 + 9.95, 2)
        sess = stripe.checkout.Session.retrieve(r.json()["session_id"])
        assert sess.total_details.amount_discount == 1950
        bad = buyer.post(f"{API}/checkout", json={"items": [{"product_id": PRODUCT2_ID, "quantity": 1}],
                                                  "origin_url": BASE_URL, "postcode": "2000", "promo_code": "NOPE_NOT_REAL"})
        assert bad.status_code == 400

    def test_checkout_without_promo(self, buyer):
        r = buyer.post(f"{API}/checkout", json={"items": [{"product_id": PRODUCT_ID, "quantity": 1}], "origin_url": BASE_URL, "postcode": "2000"})
        assert r.status_code == 200 and "checkout.stripe.com" in r.json()["checkout_url"]
        o = mdb.orders.find_one({"id": r.json()["order_id"]})
        assert o["discount"] == 0 and o["promo_code"] is None and o["total"] == 28.95

    def test_toggle_delete_404(self, admin):
        assert admin.patch(f"{API}/admin/promos/nope", json={"active": True}).status_code == 404
        p = _promo(admin)
        assert admin.delete(f"{API}/admin/promos/{p['id']}").status_code == 200
        assert admin.delete(f"{API}/admin/promos/{p['id']}").status_code == 404


# --- Order tracking
class TestTracking:
    def test_tracking_and_history(self, admin, buyer):
        oid = _paid_order(buyer.user)
        r = admin.patch(f"{API}/admin/orders/{oid}", json={"carrier": " Australia Post ", "tracking_number": "TEST123AU"})
        assert r.status_code == 200
        d = r.json()
        assert d["status"] == "paid" and d["carrier"] == "Australia Post" and d["tracking_number"] == "TEST123AU"
        r = admin.patch(f"{API}/admin/orders/{oid}", json={"status": "printing"})
        assert r.json()["status"] == "printing" and "printing" in r.json()["status_history"]
        assert r.json()["tracking_number"] == "TEST123AU"
        mine = next(o for o in buyer.get(f"{API}/orders/mine").json() if o["id"] == oid)
        assert mine["tracking_number"] == "TEST123AU" and mine["carrier"] == "Australia Post"
        assert admin.patch(f"{API}/admin/orders/{oid}", json={"status": "bogus"}).status_code == 400
        assert buyer.patch(f"{API}/admin/orders/{oid}", json={"carrier": "x"}).status_code == 403

    def test_shipped_email_contains_tracking(self, admin):
        time.sleep(3)
        s = _register("r3ship")
        oid = _paid_order(s.user)
        admin.patch(f"{API}/admin/orders/{oid}", json={"carrier": "AusPost", "tracking_number": "TESTTRK9"})
        r = admin.patch(f"{API}/admin/orders/{oid}", json={"status": "shipped"})
        assert r.status_code == 200 and "shipped" in r.json()["status_history"]
        for _ in range(15):
            time.sleep(1)
            o = mdb.orders.find_one({"id": oid})
            if o.get("shipped_email_id") and o["shipped_email_id"] != "sending":
                break
        assert o.get("shipped_email_id") and o["shipped_email_id"] != "sending"
        import sys
        for k in ("EMERGENT_EMAIL_KEY", "EMAIL_FROM_NAME", "MONGO_URL", "DB_NAME"):
            os.environ.setdefault(k, _env(k))
        sys.path.insert(0, "/app/backend")
        from emails import _shipped_intro  # noqa
        assert "AusPost TESTTRK9" in _shipped_intro(o)


# --- Wishlist
class TestWishlist:
    def test_requires_login(self):
        assert requests.get(f"{API}/wishlist").status_code == 401
        assert requests.put(f"{API}/wishlist/{PRODUCT_ID}").status_code == 401

    def test_crud_and_merge(self):
        s = _register("r3wl")
        assert s.get(f"{API}/wishlist").json() == []
        r = s.put(f"{API}/wishlist/{PRODUCT_ID}")
        assert r.status_code == 200 and [p["id"] for p in r.json()] == [PRODUCT_ID] and "_id" not in r.json()[0]
        s.put(f"{API}/wishlist/{PRODUCT_ID}")
        assert len(s.get(f"{API}/wishlist").json()) == 1
        assert len(s.put(f"{API}/wishlist/not-a-product").json()) == 1
        r = s.post(f"{API}/wishlist/merge", json={"product_ids": [PRODUCT_ID, PRODUCT2_ID, "fake"]})
        assert [p["id"] for p in r.json()] == [PRODUCT_ID, PRODUCT2_ID]
        # persists across a new session (new device)
        s2 = requests.Session()
        s2.post(f"{API}/auth/login", json={"email": s.user["email"], "password": "secret123"})
        assert len(s2.get(f"{API}/wishlist").json()) == 2
        r = s2.delete(f"{API}/wishlist/{PRODUCT_ID}")
        assert [p["id"] for p in r.json()] == [PRODUCT2_ID]
