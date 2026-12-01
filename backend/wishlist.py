from typing import List

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from auth import get_current_user
from db import db

wishlist_router = APIRouter(prefix="/api/wishlist")


class MergeIn(BaseModel):
    product_ids: List[str] = Field(default_factory=list, max_length=200)


async def _products(user_id: str):
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "wishlist": 1})
    ids = (user or {}).get("wishlist", [])
    found = {p["id"]: p async for p in db.products.find({"id": {"$in": ids}}, {"_id": 0})}
    return [found[i] for i in ids if i in found]


@wishlist_router.get("")
async def get_wishlist(user: dict = Depends(get_current_user)):
    return await _products(user["user_id"])


@wishlist_router.put("/{product_id}")
async def add_item(product_id: str, user: dict = Depends(get_current_user)):
    if await db.products.find_one({"id": product_id}, {"_id": 1}):
        await db.users.update_one({"user_id": user["user_id"]}, {"$addToSet": {"wishlist": product_id}})
    return await _products(user["user_id"])


@wishlist_router.delete("/{product_id}")
async def remove_item(product_id: str, user: dict = Depends(get_current_user)):
    await db.users.update_one({"user_id": user["user_id"]}, {"$pull": {"wishlist": product_id}})
    return await _products(user["user_id"])


@wishlist_router.post("/merge")
async def merge(body: MergeIn, user: dict = Depends(get_current_user)):
    valid = [p["id"] async for p in db.products.find({"id": {"$in": body.product_ids}}, {"_id": 0, "id": 1})]
    if valid:
        await db.users.update_one({"user_id": user["user_id"]}, {"$addToSet": {"wishlist": {"$each": valid}}})
    return await _products(user["user_id"])
