import asyncio
import uuid
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import get_current_user, require_admin
from db import db
from emails import send_quote_ready, send_quote_alert
from payments import create_checkout, expire_open_sessions

quotes_router = APIRouter(prefix="/api")


class QuoteFile(BaseModel):
    url: str
    filename: str = Field(max_length=200)


class QuoteIn(BaseModel):
    description: str = Field(min_length=5, max_length=3000)
    files: List[QuoteFile] = Field(min_length=1, max_length=5)
    color: Optional[str] = Field(None, max_length=60)
    quantity: int = Field(1, ge=1, le=500)
    origin_url: str


class QuoteReplyIn(BaseModel):
    status: Literal["quoted", "declined"]
    quote_price: Optional[float] = Field(None, gt=0, le=100000)
    admin_message: str = Field("", max_length=2000)


class QuoteCheckoutIn(BaseModel):
    origin_url: str


def _now():
    return datetime.now(timezone.utc).isoformat()


@quotes_router.post("/quotes")
async def create_quote(body: QuoteIn, user: dict = Depends(get_current_user)):
    for f in body.files:
        path = f.url.removeprefix("/api/files/")
        if not await db.files.find_one({"storage_path": path, "uploaded_by": user["user_id"]}, {"_id": 1}):
            raise HTTPException(400, "Invalid design file")
    doc = {
        "id": str(uuid.uuid4()), "user_id": user["user_id"], "email": user["email"], "name": user.get("name"),
        "description": body.description.strip(), "files": [f.model_dump() for f in body.files], "color": body.color,
        "quantity": body.quantity, "status": "pending", "quote_price": None, "admin_message": "",
        "app_url": body.origin_url, "created_at": _now(), "updated_at": _now(),
    }
    await db.quotes.insert_one(dict(doc))
    asyncio.create_task(send_quote_alert(doc))
    return doc


@quotes_router.get("/quotes/mine")
async def my_quotes(user: dict = Depends(get_current_user)):
    return await db.quotes.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@quotes_router.get("/admin/quotes")
async def admin_quotes(_: dict = Depends(require_admin)):
    return await db.quotes.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@quotes_router.patch("/admin/quotes/{quote_id}")
async def reply_quote(quote_id: str, body: QuoteReplyIn, _: dict = Depends(require_admin)):
    quote = await db.quotes.find_one({"id": quote_id}, {"_id": 0})
    if not quote:
        raise HTTPException(404, "Quote not found")
    if quote["status"] == "paid":
        raise HTTPException(400, "This quote has already been paid")
    if body.status == "quoted" and not body.quote_price:
        raise HTTPException(400, "Enter a price for the quote")
    update = {"status": body.status, "admin_message": body.admin_message.strip(), "updated_at": _now(),
              "quote_price": round(body.quote_price, 2) if body.status == "quoted" else None}
    await expire_open_sessions(quote_id)
    await db.quotes.update_one({"id": quote_id}, {"$set": update})
    quote.update(update)
    if body.status == "quoted":
        asyncio.create_task(send_quote_ready(quote))
    return quote


@quotes_router.post("/quotes/{quote_id}/checkout")
async def pay_quote(quote_id: str, body: QuoteCheckoutIn, user: dict = Depends(get_current_user)):
    quote = await db.quotes.find_one({"id": quote_id, "user_id": user["user_id"]}, {"_id": 0})
    if not quote:
        raise HTTPException(404, "Quote not found")
    if quote["status"] != "quoted":
        raise HTTPException(400, "This quote is not ready for payment")
    await expire_open_sessions(quote_id)
    line = {
        "product_id": None, "name": f"Custom print (quote #{quote_id[:8].upper()}) x{quote['quantity']}",
        "price": quote["quote_price"], "quantity": 1, "color": quote.get("color"), "note": None, "image": None,
    }
    return await create_checkout(user, [line], body.origin_url, extra={"quote_id": quote_id}, free_shipping=True)
