import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from auth import get_current_user, require_admin
from db import db

reviews_router = APIRouter(prefix="/api")
PAID_STATES = ["paid", "printing", "shipped", "delivered"]


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field("", max_length=1000)
    images: List[str] = Field(default_factory=list, max_length=4)


async def _optional_user(request: Request):
    try:
        return await get_current_user(request)
    except HTTPException:
        return None


async def _has_bought(user_id: str, product_id: str) -> bool:
    return bool(await db.orders.find_one({"user_id": user_id, "status": {"$in": PAID_STATES}, "items.product_id": product_id}, {"_id": 1}))


async def _refresh_rating(product_id: str):
    agg = await db.reviews.aggregate([
        {"$match": {"product_id": product_id}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}},
    ]).to_list(1)
    avg, n = (round(agg[0]["avg"], 1), agg[0]["n"]) if agg else (0, 0)
    await db.products.update_one({"id": product_id}, {"$set": {"rating_avg": avg, "rating_count": n}})


@reviews_router.get("/products/{product_id}/reviews")
async def list_reviews(product_id: str, request: Request):
    reviews = await db.reviews.find({"product_id": product_id}, {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(200)
    user = await _optional_user(request)
    can_review = reviewed = False
    if user:
        reviewed = bool(await db.reviews.find_one({"product_id": product_id, "user_id": user["user_id"]}, {"_id": 1}))
        can_review = not reviewed and await _has_bought(user["user_id"], product_id)
    return {"reviews": reviews, "can_review": can_review, "reviewed": reviewed}


@reviews_router.post("/products/{product_id}/reviews")
async def create_review(product_id: str, body: ReviewIn, user: dict = Depends(get_current_user)):
    if not await db.products.find_one({"id": product_id}, {"_id": 1}):
        raise HTTPException(404, "Product not found")
    if not await _has_bought(user["user_id"], product_id):
        raise HTTPException(403, "Only customers who bought this product can review it")
    if await db.reviews.find_one({"product_id": product_id, "user_id": user["user_id"]}, {"_id": 1}):
        raise HTTPException(400, "You have already reviewed this product")
    for img in body.images:
        path = img.removeprefix("/api/files/")
        if path == img or not await db.files.find_one({"storage_path": path, "uploaded_by": user["user_id"], "private": False}, {"_id": 1}):
            raise HTTPException(400, "Invalid image")
    doc = {
        "id": str(uuid.uuid4()), "product_id": product_id, "user_id": user["user_id"], "name": user.get("name") or "Customer",
        "rating": body.rating, "comment": body.comment.strip(), "images": body.images,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.reviews.insert_one(dict(doc))
    await _refresh_rating(product_id)
    doc.pop("user_id")
    return doc


@reviews_router.delete("/admin/reviews/{review_id}")
async def delete_review(review_id: str, _: dict = Depends(require_admin)):
    review = await db.reviews.find_one_and_delete({"id": review_id})
    if not review:
        raise HTTPException(404, "Review not found")
    await _refresh_rating(review["product_id"])
    return {"ok": True}
