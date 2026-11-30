import asyncio
import logging
import os
import re
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI, APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from db import db, client
from auth import auth_router, get_current_user, require_admin, seed_admin
from payments import payments_router
from seed import seed_products
from storage import init_storage, put_object, get_object

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

APP_NAME = os.environ["APP_NAME"]
CATEGORIES = [
    {"slug": "home-decor", "name": "Home Décor"},
    {"slug": "gadgets", "name": "Gadgets"},
    {"slug": "desk-accessories", "name": "Desk Accessories"},
    {"slug": "collectibles", "name": "Collectibles"},
    {"slug": "toys", "name": "Toys"},
    {"slug": "phone-accessories", "name": "Phone Accessories"},
    {"slug": "custom", "name": "Custom Prints"},
]
CATEGORY_SLUGS = {c["slug"] for c in CATEGORIES}
ORDER_STATUSES = ["pending_payment", "paid", "printing", "shipped", "delivered", "cancelled", "refunded", "expired", "failed"]
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True),
              IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "user_sessions": [IndexModel([("session_token", ASCENDING)], name="session_token", unique=True),
                      IndexModel([("expires_at", ASCENDING)], name="expires_ttl", expireAfterSeconds=0)],
    "login_attempts": [IndexModel([("identifier", ASCENDING)], name="identifier")],
    "products": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("category", ASCENDING)], name="category"),
                 IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "orders": [IndexModel([("id", ASCENDING)], name="id", unique=True),
               IndexModel([("session_id", ASCENDING)], name="session_id"),
               IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "payment_transactions": [IndexModel([("session_id", ASCENDING)], name="session_id", unique=True)],
    "files": [IndexModel([("storage_path", ASCENDING)], name="storage_path")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
api = APIRouter(prefix="/api")


class Color(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    hex: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field("", max_length=3000)
    price: float = Field(gt=0, le=100000)
    category: str
    images: List[str] = []
    colors: List[Color] = []
    stock: int = Field(0, ge=0)
    featured: bool = False
    allow_custom_note: bool = False


class OrderStatusIn(BaseModel):
    status: str


@api.get("/")
async def root():
    return {"message": "SNM3DPRINTING API"}


@api.get("/categories")
async def categories():
    counts = {c["_id"]: c["n"] async for c in db.products.aggregate([{"$group": {"_id": "$category", "n": {"$sum": 1}}}])}
    return [{**c, "count": counts.get(c["slug"], 0)} for c in CATEGORIES]


@api.get("/products")
async def list_products(
    q: Optional[str] = None, category: Optional[str] = None, min_price: Optional[float] = None,
    max_price: Optional[float] = None, featured: Optional[bool] = None,
    sort: str = Query("newest", pattern="^(newest|price_asc|price_desc|name)$"),
):
    query: dict = {}
    if q:
        q = re.escape(q)
        query["$or"] = [{"name": {"$regex": q, "$options": "i"}}, {"description": {"$regex": q, "$options": "i"}}]
    if category and category != "all":
        query["category"] = category
    if min_price is not None or max_price is not None:
        query["price"] = {k: v for k, v in (("$gte", min_price), ("$lte", max_price)) if v is not None}
    if featured is not None:
        query["featured"] = featured
    sort_spec = {"newest": ("created_at", -1), "price_asc": ("price", 1), "price_desc": ("price", -1), "name": ("name", 1)}[sort]
    return await db.products.find(query, {"_id": 0}).sort(*sort_spec).to_list(500)


@api.get("/products/{product_id}")
async def get_product(product_id: str):
    p = await db.products.find_one({"id": product_id}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Product not found")
    return p


def _validate_category(cat: str):
    if cat not in CATEGORY_SLUGS:
        raise HTTPException(400, "Invalid category")


@api.post("/admin/products")
async def create_product(body: ProductIn, _: dict = Depends(require_admin)):
    _validate_category(body.category)
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "created_at": datetime.now(timezone.utc).isoformat()}
    await db.products.insert_one(dict(doc))
    return doc


@api.put("/admin/products/{product_id}")
async def update_product(product_id: str, body: ProductIn, _: dict = Depends(require_admin)):
    _validate_category(body.category)
    res = await db.products.update_one({"id": product_id}, {"$set": body.model_dump()})
    if not res.matched_count:
        raise HTTPException(404, "Product not found")
    return await db.products.find_one({"id": product_id}, {"_id": 0})


@api.delete("/admin/products/{product_id}")
async def delete_product(product_id: str, _: dict = Depends(require_admin)):
    res = await db.products.delete_one({"id": product_id})
    if not res.deleted_count:
        raise HTTPException(404, "Product not found")
    return {"ok": True}


@api.post("/admin/upload")
async def upload_image(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in MIME:
        raise HTTPException(400, "Only JPG, PNG, WEBP or GIF images are allowed")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(400, "Image must be under 10MB")
    path = f"{APP_NAME}/products/{uuid.uuid4()}.{ext}"
    result = await asyncio.to_thread(put_object, path, data, MIME[ext])
    await db.files.insert_one({
        "id": str(uuid.uuid4()), "storage_path": result["path"], "original_filename": file.filename,
        "content_type": MIME[ext], "size": result.get("size"), "uploaded_by": admin["user_id"],
        "is_deleted": False, "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"url": f"/api/files/{result['path']}"}


@api.get("/files/{path:path}")
async def serve_file(path: str):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not record:
        raise HTTPException(404, "File not found")
    data, _ = await asyncio.to_thread(get_object, path)
    return Response(content=data, media_type=record["content_type"], headers={"Cache-Control": "public, max-age=86400"})


@api.get("/orders/mine")
async def my_orders(user: dict = Depends(get_current_user)):
    return await db.orders.find({"user_id": user["user_id"], "status": {"$ne": "pending_payment"}}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.get("/admin/orders")
async def admin_orders(status: Optional[str] = None, _: dict = Depends(require_admin)):
    query = {"status": status} if status and status != "all" else {}
    return await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.patch("/admin/orders/{order_id}")
async def update_order(order_id: str, body: OrderStatusIn, _: dict = Depends(require_admin)):
    if body.status not in ORDER_STATUSES:
        raise HTTPException(400, "Invalid status")
    res = await db.orders.update_one({"id": order_id}, {"$set": {"status": body.status, "updated_at": datetime.now(timezone.utc).isoformat()}})
    if not res.matched_count:
        raise HTTPException(404, "Order not found")
    return await db.orders.find_one({"id": order_id}, {"_id": 0})


@api.get("/admin/stats")
async def admin_stats(_: dict = Depends(require_admin)):
    paid_states = ["paid", "printing", "shipped", "delivered"]
    agg = await db.orders.aggregate([
        {"$match": {"status": {"$in": paid_states}}},
        {"$group": {"_id": None, "revenue": {"$sum": "$total"}, "n": {"$sum": 1}}},
    ]).to_list(1)
    return {
        "revenue": round(agg[0]["revenue"], 2) if agg else 0,
        "paid_orders": agg[0]["n"] if agg else 0,
        "in_production": await db.orders.count_documents({"status": {"$in": ["paid", "printing"]}}),
        "products": await db.products.count_documents({}),
        "customers": await db.users.count_documents({"role": "customer"}),
    }


app.include_router(api)
app.include_router(auth_router)
app.include_router(payments_router)

app.add_middleware(
    CORSMiddleware, allow_credentials=True, allow_origin_regex=".*", allow_methods=["*"], allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await seed_admin()
    await seed_products()
    try:
        await asyncio.to_thread(init_storage)
        logger.info("Storage initialized")
    except Exception as e:
        logger.error("Storage init failed: %s", e)


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
