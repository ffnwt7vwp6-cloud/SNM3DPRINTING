import asyncio
import os
import uuid
import logging
from datetime import datetime, timezone
from typing import List, Optional

import stripe
from pymongo.errors import DuplicateKeyError
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from auth import get_current_user
from db import db
from emails import send_order_confirmation
from datetime import timedelta
from promos import resolve_promo, stripe_coupon, claim_promo, release_promo
from shipping import FREE_SHIPPING_OVER, quote as shipping_quote, get_shipping_config, zone_for

stripe.api_key = os.environ["STRIPE_SECRET_KEY"]
STRIPE_WEBHOOK_SECRET = os.environ["STRIPE_WEBHOOK_SECRET"]
CURRENCY = "aud"
TAX_MODE = "calc_only"
PROMO_SESSION_MINUTES = 30
logger = logging.getLogger(__name__)

payments_router = APIRouter()


class CartItemIn(BaseModel):
    product_id: str
    color: Optional[str] = None
    quantity: int = Field(1, ge=1, le=50)
    note: Optional[str] = Field(None, max_length=200)


class CheckoutIn(BaseModel):
    items: List[CartItemIn] = Field(min_length=1)
    origin_url: str
    promo_code: Optional[str] = Field(None, max_length=30)
    postcode: Optional[str] = Field(None, max_length=10)


async def _build_items(items: List[CartItemIn]):
    lines = []
    for it in items:
        p = await db.products.find_one({"id": it.product_id}, {"_id": 0})
        if not p:
            raise HTTPException(400, "A product in your cart is no longer available")
        if p.get("sold_out") or p.get("stock", 0) <= 0:
            raise HTTPException(400, f"{p['name']} is sold out")
        colors = p.get("colors", [])
        available = [c for c in colors if not c.get("sold_out")]
        if colors and not available:
            raise HTTPException(400, f"{p['name']} is sold out")
        chosen = next((c for c in colors if c["name"] == it.color), None)
        if it.color and colors and not chosen:
            raise HTTPException(400, f"{p['name']} is no longer available in {it.color} - please pick another colour")
        chosen = chosen or (available[0] if available else None)
        if chosen and chosen.get("sold_out"):
            raise HTTPException(400, f"{p['name']} in {chosen['name']} is sold out - please pick another colour")
        if it.quantity > p.get("stock", 0):
            raise HTTPException(400, f"Only {max(p.get('stock', 0), 0)} of {p['name']} left in stock")
        lines.append({
            "product_id": p["id"], "name": p["name"], "price": float(p["price"]), "quantity": it.quantity,
            "color": chosen["name"] if chosen else None, "note": it.note if p.get("allow_custom_note") else None,
            "image": (chosen or {}).get("image") or (p.get("images") or [None])[0],
        })
    return lines


def _create_session(kwargs):
    if TAX_MODE == "calc_only":
        try:
            return stripe.checkout.Session.create(**kwargs, automatic_tax={"enabled": True})
        except stripe.error.InvalidRequestError as e:
            logger.warning("Automatic tax unavailable, continuing without: %s", e.user_message)
    return stripe.checkout.Session.create(**kwargs)


@payments_router.post("/api/checkout")
async def checkout(body: CheckoutIn, user: dict = Depends(get_current_user)):
    lines = await _build_items(body.items)
    subtotal = round(sum(line["price"] * line["quantity"] for line in lines), 2)
    if subtotal >= FREE_SHIPPING_OVER and not (body.postcode or "").strip():
        ship = {"postcode": None, "zone": None, "rate": 0.0, "free": True, "shipping": 0.0}
    elif not (body.postcode or "").strip():
        raise HTTPException(400, "Enter your postcode to calculate shipping")
    else:
        ship = await shipping_quote(body.postcode, subtotal)
    if not (body.promo_code and body.promo_code.strip()):
        return await create_checkout(user, lines, body.origin_url, ship=ship)
    code = body.promo_code.strip().upper()
    stale = (datetime.now(timezone.utc) - timedelta(minutes=PROMO_SESSION_MINUTES + 1)).isoformat()
    await expire_sessions({"promo_code": code, "created_at": {"$lt": stale}})
    promo = await resolve_promo(code, user, subtotal)
    lock = f"{user['user_id']}:{code}"
    try:
        await db.promo_locks.insert_one({"key": lock, "created_at": datetime.now(timezone.utc)})
    except DuplicateKeyError:
        raise HTTPException(409, "Your checkout is already being prepared - please wait a moment")
    try:
        # One open checkout per shopper per code: replace the previous one and give its use back
        await expire_sessions({"promo_code": code, "user_id": user["user_id"]})
        await claim_promo(code)
        try:
            return await create_checkout(user, lines, body.origin_url, promo=promo, ship=ship)
        except Exception:
            await release_promo(code)
            raise
    finally:
        await db.promo_locks.delete_one({"key": lock})


async def create_checkout(user: dict, lines: list, origin_url: str, extra: Optional[dict] = None, free_shipping: bool = False, promo=None, ship: Optional[dict] = None):
    subtotal = round(sum(line["price"] * line["quantity"] for line in lines), 2)
    ship = ship or {"postcode": None, "zone": None, "rate": 0.0, "free": True, "shipping": 0.0}
    shipping = 0.0 if free_shipping else ship["shipping"]
    ship_label = "Free shipping" if shipping == 0 else f"Shipping to {ship['postcode']} - {ship['zone']}"
    discount = promo[1] if promo else 0.0
    order_id = str(uuid.uuid4())
    line_items = [{
        "quantity": line["quantity"],
        "price_data": {
            "currency": CURRENCY, "unit_amount": int(round(line["price"] * 100)), "tax_behavior": "exclusive",
            "product_data": {
                "name": line["name"], "tax_code": "txcd_99999999",
                "description": " / ".join(filter(None, [line.get("color") and f"Colour: {line['color']}", line.get("note") and f"Note: {line['note']}"])) or None,
            },
        },
    } for line in lines]
    for li in line_items:
        if li["price_data"]["product_data"]["description"] is None:
            li["price_data"]["product_data"].pop("description")
    kwargs = dict(
        mode="payment", line_items=line_items, customer_email=user["email"],
        success_url=f"{origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{origin_url}/payment/cancel",
        billing_address_collection="required",
        shipping_address_collection={"allowed_countries": ["AU"]},
        shipping_options=[{"shipping_rate_data": {
            "type": "fixed_amount", "display_name": ship_label[:100],
            "fixed_amount": {"amount": int(round(shipping * 100)), "currency": CURRENCY}, "tax_behavior": "exclusive",
        }}],
        metadata={"user_id": user["user_id"], "order_id": order_id},
    )
    if promo:
        kwargs["expires_at"] = int((datetime.now(timezone.utc) + timedelta(minutes=PROMO_SESSION_MINUTES)).timestamp())
    if discount > 0:
        kwargs["discounts"] = [{"coupon": stripe_coupon(promo[0], discount)}]
    try:
        session = _create_session(kwargs)
    except stripe.error.InvalidRequestError as e:
        logger.warning("Checkout session rejected: %s", e.user_message)
        raise HTTPException(400, "We couldn't start checkout. Please refresh the page and try again.")
    now = datetime.now(timezone.utc).isoformat()
    await db.orders.insert_one({
        "id": order_id, "user_id": user["user_id"], "email": user["email"], "name": user.get("name"),
        "items": lines, "subtotal": subtotal, "shipping": shipping, "discount": discount,
        "promo_code": promo[0]["code"] if promo else None,
        "promo_first_order": bool(promo and promo[0].get("first_order_only")),
        "shipping_postcode": ship["postcode"], "shipping_zone": ship["zone"], "total": round(subtotal - discount + shipping, 2),
        "currency": CURRENCY, "status": "pending_payment", "payment_status": "pending",
        "session_id": session.id, "app_url": origin_url, "created_at": now, "updated_at": now, **(extra or {}),
    })
    await db.payment_transactions.insert_one({
        "session_id": session.id, "user_id": user["user_id"], "order_id": order_id,
        "amount": round(subtotal - discount + shipping, 2), "currency": CURRENCY, "status": "initiated",
        "payment_status": "pending", "created_at": now, "updated_at": now,
    })
    return {"checkout_url": session.url, "session_id": session.id, "order_id": order_id}


async def close_order(session_id: str, state: str = "expired"):
    order = await db.orders.find_one_and_update(
        {"session_id": session_id, "payment_status": {"$ne": "paid"}, "promo_released": {"$ne": True}},
        {"$set": {"status": state, "payment_status": state, "promo_released": True}}, projection={"_id": 0, "promo_code": 1},
    )
    await db.payment_transactions.update_one({"session_id": session_id, "payment_status": {"$ne": "paid"}}, {"$set": {"status": state, "payment_status": state}})
    if order and order.get("promo_code"):
        await release_promo(order["promo_code"])


async def expire_sessions(query: dict):
    async for o in db.orders.find({**query, "status": "pending_payment"}, {"_id": 0, "session_id": 1}):
        try:
            stripe.checkout.Session.expire(o["session_id"])
        except stripe.error.StripeError:
            try:
                if stripe.checkout.Session.retrieve(o["session_id"]).status == "complete":
                    continue
            except stripe.error.StripeError:
                pass
        await close_order(o["session_id"])


async def expire_open_sessions(quote_id: str):
    await expire_sessions({"quote_id": quote_id})


async def _postcode_mismatch(session_id: str, actual: Optional[str]):
    order = await db.orders.find_one({"session_id": session_id}, {"_id": 0, "shipping_postcode": 1, "shipping": 1})
    quoted = (order or {}).get("shipping_postcode")
    if not order or not quoted or not actual or order.get("shipping", 0) == 0 or actual.strip() == quoted:
        return None
    try:
        real = zone_for(await get_shipping_config(), actual.strip())
    except ValueError:
        return {"quoted_postcode": quoted, "actual_postcode": actual, "quoted_rate": order["shipping"], "actual_rate": None, "actual_zone": None}
    if abs(real["rate"] - order["shipping"]) < 0.005:
        return None
    return {"quoted_postcode": quoted, "actual_postcode": actual, "quoted_rate": order["shipping"], "actual_rate": real["rate"], "actual_zone": real["zone"]}


async def _mark_paid(session_id: str, s: dict):
    now = datetime.now(timezone.utc).isoformat()
    res = await db.payment_transactions.update_one(
        {"session_id": session_id, "payment_status": {"$ne": "paid"}},
        {"$set": {"status": "completed", "payment_status": "paid",
                  "stripe_payment_intent_id": s.get("payment_intent"), "updated_at": now}},
    )
    if res.modified_count:
        details = s.get("customer_details") or {}
        shipping = (s.get("collected_information") or {}).get("shipping_details") or s.get("shipping_details") or {}
        address = shipping.get("address") or details.get("address")
        mismatch = await _postcode_mismatch(session_id, (address or {}).get("postal_code"))
        await db.orders.update_one({"session_id": session_id}, {"$set": {
            "status": "paid", "payment_status": "paid", "amount_paid": (s.get("amount_total") or 0) / 100, "status_history.paid": now,
            "shipping_address": dict(address) if address else None, "shipping_mismatch": mismatch, "updated_at": now,
        }})
        order = await db.orders.find_one({"session_id": session_id}, {"_id": 0, "id": 1, "user_id": 1, "items": 1, "quote_id": 1, "promo_code": 1, "promo_released": 1})
        for line in (order or {}).get("items", []):
            if line.get("product_id"):
                await db.products.update_one({"id": line["product_id"]}, [{"$set": {"stock": {"$max": [0, {"$subtract": ["$stock", line["quantity"]]}]}}}])
        if order and order.get("promo_code"):
            inc = {"uses": 1, "claimed": 1} if order.get("promo_released") else {"uses": 1}
            await db.promo_codes.update_one({"code": order["promo_code"]}, {"$inc": inc})
        if order:
            # A paid order ends "first order" eligibility: close other open first-order checkouts
            await expire_sessions({"user_id": order["user_id"], "promo_first_order": True, "session_id": {"$ne": session_id}})
        if order and order.get("quote_id"):
            await db.quotes.update_one({"id": order["quote_id"]}, {"$set": {"status": "paid", "order_id": order["id"], "updated_at": now}})
        if order:
            asyncio.create_task(send_order_confirmation(order["id"]))


@payments_router.get("/api/payments/status/{session_id}")
async def payment_status(session_id: str):
    record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not record:
        raise HTTPException(404, "Transaction not found")
    if record.get("payment_status") != "paid":
        try:
            s = stripe.checkout.Session.retrieve(session_id)
            if s.payment_status == "paid" or s.status == "complete":
                await _mark_paid(session_id, s.to_dict())
                record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
            elif s.status == "expired":
                await close_order(session_id)
                record["status"], record["payment_status"] = "expired", "expired"
        except stripe.error.StripeError:
            pass
    return {"session_id": record["session_id"], "status": record["status"], "payment_status": record["payment_status"]}


@payments_router.post("/api/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, sig, STRIPE_WEBHOOK_SECRET)
    except (stripe.error.SignatureVerificationError, ValueError):
        raise HTTPException(400, "Invalid signature")
    obj, t = event["data"]["object"], event["type"]
    if t in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        if t != "checkout.session.completed" or obj.get("payment_status") == "paid":
            await _mark_paid(obj["id"], obj.to_dict() if hasattr(obj, "to_dict") else dict(obj))
    elif t in ("checkout.session.async_payment_failed", "checkout.session.expired"):
        await close_order(obj["id"], "failed" if t.endswith("failed") else "expired")
    elif t == "charge.refunded":
        pi = obj.get("payment_intent")
        await db.payment_transactions.update_one({"stripe_payment_intent_id": pi}, {"$set": {"status": "refunded", "payment_status": "refunded"}})
        tx = await db.payment_transactions.find_one({"stripe_payment_intent_id": pi}, {"_id": 0, "session_id": 1})
        if tx:
            await db.orders.update_one({"session_id": tx["session_id"]}, {"$set": {"status": "refunded", "payment_status": "refunded"}})
    return {"status": "ok"}
