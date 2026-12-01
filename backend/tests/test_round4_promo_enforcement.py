# SNM3DPRINTING round 4: promo usage enforcement (claim/release), stale expiry, webhook idempotency, PATCH model
import hashlib
import hmac
import json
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


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
stripe.api_key = _env("STRIPE_SECRET_KEY")
WHSEC = _env("STRIPE_WEBHOOK_SECRET")
CREATED = {"users": [], "promos": [], "orders": []}
PRODUCT_ID = "8bb1854b-09c2-4196-89c1-af394ad46a96"  # A$19


def _register(tag):
    s = requests.Session()
    email = f"delivered+r4{tag}{uuid.uuid4().hex[:6]}@resend.dev"
    r = s.post(f"{API}/auth/register", json={"name": "TEST_R4 User", "email": email, "password": "secret123"})
    assert r.status_code == 200, r.text
    s.user = s.get(f"{API}/auth/me").json()
    CREATED["users"].append(s.user["user_id"])
    return s


def _promo(admin, **kw):
    body = {"code": f"TEST{uuid.uuid4().hex[:6]}", "kind": "percent", "value": 10, **kw}
    r = admin.post(f"{API}/admin/promos", json=body)
    assert r.status_code == 200, r.text
    CREATED["promos"].append(r.json()["id"])
    return r.json()


def _checkout(s, code, qty=1):
    return s.post(f"{API}/checkout", json={"items": [{"product_id": PRODUCT_ID, "quantity": qty}],
                                           "origin_url": BASE_URL, "postcode": "2000", "promo_code": code})


def _p(code):
    return mdb.promo_codes.find_one({"code": code}, {"_id": 0})


def _signed(event):
    payload = json.dumps(event)
    t = int(time.time())
    sig = hmac.new(WHSEC.encode(), f"{t}.{payload}".encode(), hashlib.sha256).hexdigest()
    return payload, {"stripe-signature": f"t={t},v1={sig}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=ADMIN)
    if r.status_code != 200:
        pytest.skip("admin login failed")
    return s


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    users = CREATED["users"]
    sids = [o["session_id"] for o in mdb.orders.find({"user_id": {"$in": users}}, {"session_id": 1})]
    for sid in sids:
        try:
            stripe.checkout.Session.expire(sid)
        except Exception:
            pass
    mdb.orders.delete_many({"user_id": {"$in": users}})
    mdb.payment_transactions.delete_many({"user_id": {"$in": users}})
    mdb.wishlists.delete_many({"user_id": {"$in": users}})
    mdb.users.delete_many({"user_id": {"$in": users}})
    for pid in CREATED["promos"]:
        mdb.promo_codes.delete_one({"id": pid})


# --- max_uses=1 reservation
class TestMaxUses:
    def test_reserve_refuse_and_reopen(self, admin):
        p = _promo(admin, max_uses=1)
        code = p["code"]
        a, b = _register("a"), _register("b")
        r1 = _checkout(a, code)
        assert r1.status_code == 200, r1.text
        assert _p(code)["claimed"] == 1 and _p(code)["uses"] == 0
        s1 = stripe.checkout.Session.retrieve(r1.json()["session_id"])
        assert 28 * 60 <= s1.expires_at - int(time.time()) <= 31 * 60
        rb = _checkout(b, code)
        assert rb.status_code == 400 and "fully used" in rb.json()["detail"]
        assert _p(code)["claimed"] == 1
        r2 = _checkout(a, code)
        assert r2.status_code == 200, r2.text
        assert _p(code)["claimed"] == 1
        old = mdb.orders.find_one({"id": r1.json()["order_id"]})
        assert old["status"] == "expired" and old["promo_released"] is True
        assert stripe.checkout.Session.retrieve(r1.json()["session_id"]).status == "expired"
        # B still refused
        assert _checkout(b, code).status_code == 400
        TestMaxUses.ctx = (code, a, b, r2.json())

    def test_validate_for_holder_while_open(self):
        # A holds the only reserved use; the cart recheck/apply calls /promo/validate
        code, a, b, _ = TestMaxUses.ctx
        r = a.post(f"{API}/promo/validate", json={"code": code, "subtotal": 19})
        print("validate for holder:", r.status_code, r.text)
        assert r.status_code == 200, f"Holder of open checkout cannot re-apply code: {r.text}"

    def test_stale_pending_released(self):
        code, a, b, last = TestMaxUses.ctx
        old = (datetime.now(timezone.utc) - timedelta(minutes=40)).isoformat()
        mdb.orders.update_one({"id": last["order_id"]}, {"$set": {"created_at": old}})
        rb = _checkout(b, code)
        assert rb.status_code == 200, rb.text
        assert _p(code)["claimed"] == 1
        o = mdb.orders.find_one({"id": last["order_id"]})
        assert o["status"] == "expired" and o["promo_released"] is True
        TestMaxUses.b_session = rb.json()["session_id"]

    def test_status_poll_and_webhook_release_once(self):
        code, *_ = TestMaxUses.ctx
        sid = TestMaxUses.b_session
        stripe.checkout.Session.expire(sid)
        for _ in range(2):
            r = requests.get(f"{API}/payments/status/{sid}")
            assert r.status_code == 200 and r.json()["payment_status"] == "expired"
        assert _p(code)["claimed"] == 0
        payload, headers = _signed({"id": "evt_test", "type": "checkout.session.expired", "data": {"object": {"id": sid}}})
        assert requests.post(f"{API}/stripe/webhook", data=payload, headers=headers).status_code == 200
        assert _p(code)["claimed"] == 0
        o = mdb.orders.find_one({"session_id": sid})
        assert o["status"] == "expired" and o["promo_released"] is True


# --- webhook release path (failed/expired) on a fresh session
class TestWebhookRelease:
    def test_webhook_expired_releases_once(self, admin):
        p = _promo(admin, max_uses=2)
        u = _register("w")
        r = _checkout(u, p["code"])
        assert r.status_code == 200 and _p(p["code"])["claimed"] == 1
        sid = r.json()["session_id"]
        payload, headers = _signed({"id": "evt_t2", "type": "checkout.session.async_payment_failed", "data": {"object": {"id": sid}}})
        for _ in range(2):
            assert requests.post(f"{API}/stripe/webhook", data=payload, headers=headers).status_code == 200
        assert _p(p["code"])["claimed"] == 0
        assert mdb.orders.find_one({"session_id": sid})["status"] == "failed"
        bad = requests.post(f"{API}/stripe/webhook", data=payload, headers={"stripe-signature": "t=1,v1=bad"})
        assert bad.status_code == 400


# --- first_order_only: one open session per user
class TestFirstOrder:
    def test_one_open_session_and_paid_block(self, admin):
        p = _promo(admin, first_order_only=True)
        u = _register("f")
        r1, r2 = _checkout(u, p["code"]), _checkout(u, p["code"])
        assert r1.status_code == 200 and r2.status_code == 200
        assert mdb.orders.count_documents({"user_id": u.user["user_id"], "promo_code": p["code"], "status": "pending_payment"}) == 1
        assert _p(p["code"])["claimed"] == 1
        assert mdb.orders.find_one({"id": r1.json()["order_id"]})["promo_first_order"] is True
        # simulate a paid order -> code refused
        oid = str(uuid.uuid4())
        mdb.orders.insert_one({"id": oid, "user_id": u.user["user_id"], "status": "paid", "payment_status": "paid",
                               "session_id": "cs_fake_" + oid, "created_at": datetime.now(timezone.utc).isoformat()})
        r3 = _checkout(u, p["code"])
        assert r3.status_code == 400 and "first order only" in r3.json()["detail"]
        # a refused attempt has no side effects: the open session keeps its reservation
        # (in real payments _mark_paid expires it; this paid order was inserted directly)
        assert _p(p["code"])["claimed"] == 1


# --- concurrency: parallel checkouts by different users on max_uses=1
class TestConcurrency:
    def test_parallel_claims(self, admin):
        from concurrent.futures import ThreadPoolExecutor
        p = _promo(admin, max_uses=1)
        users = [_register(f"c{i}") for i in range(4)]
        with ThreadPoolExecutor(4) as ex:
            res = list(ex.map(lambda s: _checkout(s, p["code"]), users))
        codes = [r.status_code for r in res]
        print("parallel:", codes)
        assert codes.count(200) == 1
        assert _p(p["code"])["claimed"] == 1

    def test_same_user_parallel_first_order(self, admin):
        from concurrent.futures import ThreadPoolExecutor
        p = _promo(admin, first_order_only=True)
        u = _register("pf")
        with ThreadPoolExecutor(3) as ex:
            res = list(ex.map(lambda _: _checkout(u, p["code"]), range(3)))
        open_n = mdb.orders.count_documents({"user_id": u.user["user_id"], "promo_code": p["code"], "status": "pending_payment"})
        print("same-user parallel:", [r.status_code for r in res], "open:", open_n, "claimed:", _p(p["code"])["claimed"])
        assert open_n == 1, f"{open_n} open first-order sessions for one user"


# --- PATCH model
class TestPatch:
    def test_patch_model(self, admin):
        p = _promo(admin)
        assert admin.patch(f"{API}/admin/promos/{p['id']}", json={}).status_code == 422
        assert admin.patch(f"{API}/admin/promos/{p['id']}", json={"active": "maybe"}).status_code == 422
        r = admin.patch(f"{API}/admin/promos/{p['id']}", json={"active": False})
        assert r.status_code == 200 and r.json()["active"] is False and "_id" not in r.json()
        u = _register("x")
        assert _checkout(u, p["code"]).status_code == 400
        assert u.patch(f"{API}/admin/promos/{p['id']}", json={"active": True}).status_code == 403
