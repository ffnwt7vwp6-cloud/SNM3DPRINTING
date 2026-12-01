# SNM3DPRINTING backend regression tests: catalogue, auth, admin, checkout, uploads
import io
import os
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@snm3dprinting.com", "password": "Admin@3D2026"}


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=ADMIN)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code} {r.text}")
    return s


@pytest.fixture(scope="module")
def customer():
    s = requests.Session()
    email = f"test_cust_{uuid.uuid4().hex[:8]}@example.com"
    r = s.post(f"{API}/auth/register", json={"name": "TEST_Customer", "email": email, "password": "secret123"})
    assert r.status_code == 200, r.text
    s.email = email
    uid = s.get(f"{API}/auth/me").json()["user_id"]
    yield s
    # teardown: remove only this run's customer and its orders/transactions
    from pymongo import MongoClient
    env = dict(l.strip().split("=", 1) for l in open("/app/backend/.env") if "=" in l)
    mdb = MongoClient(env["MONGO_URL"].strip('"'))[env["DB_NAME"].strip('"')]
    for coll in ("orders", "payment_transactions", "user_sessions"):
        mdb[coll].delete_many({"user_id": uid})
    mdb.users.delete_one({"user_id": uid})


@pytest.fixture(scope="module")
def created_ids():
    return []


@pytest.fixture(scope="module", autouse=True)
def cleanup(created_ids):
    yield
    s = requests.Session()
    if s.post(f"{API}/auth/login", json=ADMIN).status_code == 200:
        for pid in created_ids:
            s.delete(f"{API}/admin/products/{pid}")


# --- Catalogue
class TestCatalogue:
    def test_categories(self):
        r = requests.get(f"{API}/categories")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 7
        assert {c["slug"] for c in data} >= {"home-decor", "custom", "toys"}
        assert all(isinstance(c["count"], int) for c in data)

    def test_products_list_and_filters(self):
        allp = requests.get(f"{API}/products").json()
        assert len(allp) >= 10
        assert all("_id" not in p for p in allp)
        cust = requests.get(f"{API}/products", params={"category": "custom"}).json()
        assert cust and all(p["category"] == "custom" for p in cust)
        q = requests.get(f"{API}/products", params={"q": "dragon"}).json()
        assert any("Dragon" in p["name"] for p in q)
        rng = requests.get(f"{API}/products", params={"min_price": 30, "max_price": 50}).json()
        assert rng and all(30 <= p["price"] <= 50 for p in rng)
        asc = requests.get(f"{API}/products", params={"sort": "price_asc"}).json()
        prices = [p["price"] for p in asc]
        assert prices == sorted(prices)
        feat = requests.get(f"{API}/products", params={"featured": "true"}).json()
        assert feat and all(p["featured"] for p in feat)

    def test_search_regex_special_chars(self):
        r = requests.get(f"{API}/products", params={"q": "("})
        assert r.status_code == 200, f"regex injection -> {r.status_code}"

    def test_product_detail_and_404(self):
        p = requests.get(f"{API}/products").json()[0]
        r = requests.get(f"{API}/products/{p['id']}")
        assert r.status_code == 200 and r.json()["name"] == p["name"]
        assert requests.get(f"{API}/products/nope").status_code == 404


# --- Auth
class TestAuth:
    def test_admin_login_cookies(self):
        r = requests.post(f"{API}/auth/login", json=ADMIN)
        assert r.status_code == 200
        assert r.json()["role"] == "admin"
        sc = r.headers.get("set-cookie", "").lower()
        assert "access_token" in sc and "httponly" in sc and "refresh_token" in sc

    def test_register_me_logout(self, customer):
        me = customer.get(f"{API}/auth/me")
        assert me.status_code == 200 and me.json()["role"] == "customer"
        assert "password_hash" not in me.json()

    def test_duplicate_register(self, customer):
        r = requests.post(f"{API}/auth/register", json={"name": "x", "email": customer.email, "password": "secret123"})
        assert r.status_code == 400

    def test_wrong_password_and_lockout(self, customer):
        email = customer.email
        codes = [requests.post(f"{API}/auth/login", json={"email": email, "password": "bad"}).status_code for _ in range(5)]
        assert codes == [401] * 5
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "secret123"})
        assert r.status_code == 429

    def test_refresh(self):
        s = requests.Session()
        s.post(f"{API}/auth/login", json=ADMIN)
        assert s.post(f"{API}/auth/refresh").status_code == 200

    def test_unauth_me(self):
        assert requests.get(f"{API}/auth/me").status_code == 401


# --- Role guards
class TestGuards:
    def test_customer_forbidden_admin(self, customer):
        for path in ("/admin/stats", "/admin/orders"):
            assert customer.get(f"{API}{path}").status_code == 403
        assert customer.post(f"{API}/admin/products", json={"name": "x", "price": 1, "category": "toys"}).status_code == 403

    def test_anon_admin_401(self):
        assert requests.get(f"{API}/admin/stats").status_code == 401


# --- Admin product CRUD + upload
class TestAdminProducts:
    def test_crud(self, admin, created_ids):
        body = {"name": "TEST_Widget", "description": "d", "price": 12.5, "category": "gadgets", "stock": 3,
                "colors": [{"name": "Test Red", "hex": "#FF0000"}], "images": []}
        r = admin.post(f"{API}/admin/products", json=body)
        assert r.status_code == 200, r.text
        pid = r.json()["id"]
        created_ids.append(pid)
        assert requests.get(f"{API}/products/{pid}").json()["price"] == 12.5
        body["price"] = 15
        u = admin.put(f"{API}/admin/products/{pid}", json=body)
        assert u.status_code == 200 and u.json()["price"] == 15
        assert requests.get(f"{API}/products/{pid}").json()["price"] == 15
        assert admin.post(f"{API}/admin/products", json={**body, "category": "bad"}).status_code == 400
        assert admin.post(f"{API}/admin/products", json={**body, "colors": [{"name": "x", "hex": "red"}]}).status_code == 422
        d = admin.delete(f"{API}/admin/products/{pid}")
        assert d.status_code == 200
        assert requests.get(f"{API}/products/{pid}").status_code == 404

    def test_upload_and_serve(self, admin):
        png = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                            "1f15c4890000000d49444154789c6360000000000200015e2ca4f40000000049454e44ae426082")
        r = admin.post(f"{API}/admin/upload", files={"file": ("t.png", io.BytesIO(png), "image/png")})
        assert r.status_code == 200, r.text
        url = r.json()["url"]
        assert url.startswith("/api/files/")
        g = requests.get(f"{BASE_URL}{url}")
        assert g.status_code == 200 and g.headers["content-type"].startswith("image/png")
        bad = admin.post(f"{API}/admin/upload", files={"file": ("t.txt", io.BytesIO(b"x"), "text/plain")})
        assert bad.status_code == 400

    def test_stats(self, admin):
        r = admin.get(f"{API}/admin/stats")
        assert r.status_code == 200
        assert {"revenue", "paid_orders", "products", "customers", "in_production"} <= set(r.json())


# --- Checkout / payments
class TestCheckout:
    def test_checkout_requires_auth(self):
        p = requests.get(f"{API}/products").json()[0]
        r = requests.post(f"{API}/checkout", json={"items": [{"product_id": p["id"], "quantity": 1}], "origin_url": BASE_URL, "postcode": "2000"})
        assert r.status_code == 401

    def test_checkout_session(self, customer):
        p = requests.get(f"{API}/products", params={"category": "custom"}).json()[0]
        r = customer.post(f"{API}/checkout", json={"items": [{"product_id": p["id"], "color": p["colors"][1]["name"],
                                                               "quantity": 1, "note": "TEST_note"}], "origin_url": BASE_URL, "postcode": "2000"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "checkout.stripe.com" in data["checkout_url"]
        st = requests.get(f"{API}/payments/status/{data['session_id']}")
        assert st.status_code == 200 and st.json()["payment_status"] != "paid"
        # pending orders hidden from customer history
        mine = customer.get(f"{API}/orders/mine").json()
        assert all(o["id"] != data["order_id"] for o in mine)

    def test_checkout_invalid_product(self, customer):
        r = customer.post(f"{API}/checkout", json={"items": [{"product_id": "nope", "quantity": 1}], "origin_url": BASE_URL, "postcode": "2000"})
        assert r.status_code == 400

    def test_status_unknown(self):
        assert requests.get(f"{API}/payments/status/cs_test_nope").status_code == 404

    def test_admin_orders_and_status(self, admin):
        r = admin.get(f"{API}/admin/orders")
        assert r.status_code == 200
        assert admin.patch(f"{API}/admin/orders/nope", json={"status": "paid"}).status_code == 404
        if r.json():
            assert admin.patch(f"{API}/admin/orders/{r.json()[0]['id']}", json={"status": "zzz"}).status_code == 400
        f = admin.get(f"{API}/admin/orders", params={"status": "pending_payment"}).json()
        assert all(o["status"] == "pending_payment" for o in f)
