import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

import stripe
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import get_current_user, require_admin
from db import db

promos_router = APIRouter(prefix="/api")
PAID_STATES = ["paid", "printing", "shipped", "delivered"]


class PromoIn(BaseModel):
    code: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_-]+$")
    kind: Literal["percent", "fixed"]
    value: float = Field(gt=0, le=10000)
    min_subtotal: float = Field(0, ge=0)
    max_uses: Optional[int] = Field(None, ge=1)
    first_order_only: bool = False
    active: bool = True
    expires_at: Optional[str] = None


class PromoActiveIn(BaseModel):
    active: bool


class PromoCheckIn(BaseModel):
    code: str = Field(max_length=30)
    subtotal: float = Field(ge=0)


def _discount(promo: dict, subtotal: float) -> float:
    raw = subtotal * promo["value"] / 100 if promo["kind"] == "percent" else promo["value"]
    return round(min(raw, subtotal), 2)


async def resolve_promo(code: str, user: dict, subtotal: float):
    promo = await db.promo_codes.find_one({"code": code.strip().upper()}, {"_id": 0})
    if not promo or not promo.get("active"):
        raise HTTPException(400, "That discount code isn't valid")
    if promo.get("expires_at") and promo["expires_at"] < datetime.now(timezone.utc).date().isoformat():
        raise HTTPException(400, "That discount code has expired")
    own_open = await db.orders.count_documents({"user_id": user["user_id"], "promo_code": promo["code"], "status": "pending_payment", "promo_released": {"$ne": True}})
    if promo.get("max_uses") and promo.get("claimed", promo.get("uses", 0)) - own_open >= promo["max_uses"]:
        raise HTTPException(400, "That discount code has been fully used")
    if subtotal < promo.get("min_subtotal", 0):
        raise HTTPException(400, f"Spend at least A${promo['min_subtotal']:.2f} to use this code")
    if promo.get("first_order_only") and await db.orders.find_one({"user_id": user["user_id"], "status": {"$in": PAID_STATES}}, {"_id": 1}):
        raise HTTPException(400, "This code is for your first order only")
    return promo, _discount(promo, subtotal)


async def claim_promo(code: str) -> None:
    res = await db.promo_codes.update_one(
        {"code": code, "active": True, "$or": [{"max_uses": None}, {"$expr": {"$lt": [{"$ifNull": ["$claimed", 0]}, "$max_uses"]}}]},
        {"$inc": {"claimed": 1}},
    )
    if not res.modified_count:
        raise HTTPException(400, "That discount code has been fully used")


async def release_promo(code: str) -> None:
    await db.promo_codes.update_one({"code": code, "claimed": {"$gt": 0}}, {"$inc": {"claimed": -1}})


def stripe_coupon(promo: dict, discount: float) -> str:
    coupon = stripe.Coupon.create(amount_off=int(round(discount * 100)), currency="aud", duration="once", name=f"Code {promo['code']}"[:40])
    return coupon.id


@promos_router.post("/promo/validate")
async def validate_promo(body: PromoCheckIn, user: dict = Depends(get_current_user)):
    promo, discount = await resolve_promo(body.code, user, body.subtotal)
    return {"code": promo["code"], "kind": promo["kind"], "value": promo["value"], "discount": discount}


@promos_router.get("/admin/promos")
async def list_promos(_: dict = Depends(require_admin)):
    return await db.promo_codes.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@promos_router.post("/admin/promos")
async def create_promo(body: PromoIn, _: dict = Depends(require_admin)):
    code = body.code.upper()
    if body.kind == "percent" and body.value > 100:
        raise HTTPException(400, "Percent discount can't be over 100")
    if await db.promo_codes.find_one({"code": code}, {"_id": 1}):
        raise HTTPException(400, "A code with that name already exists")
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "code": code, "uses": 0, "claimed": 0, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.promo_codes.insert_one(dict(doc))
    return doc


@promos_router.patch("/admin/promos/{promo_id}")
async def toggle_promo(promo_id: str, body: PromoActiveIn, _: dict = Depends(require_admin)):
    res = await db.promo_codes.update_one({"id": promo_id}, {"$set": {"active": body.active}})
    if not res.matched_count:
        raise HTTPException(404, "Code not found")
    return await db.promo_codes.find_one({"id": promo_id}, {"_id": 0})


@promos_router.delete("/admin/promos/{promo_id}")
async def delete_promo(promo_id: str, _: dict = Depends(require_admin)):
    res = await db.promo_codes.delete_one({"id": promo_id})
    if not res.deleted_count:
        raise HTTPException(404, "Code not found")
    return {"ok": True}
