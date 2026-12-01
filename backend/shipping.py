import re
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from auth import require_admin
from db import db

shipping_router = APIRouter(prefix="/api")
FREE_SHIPPING_OVER = 80.0
POSTCODE_RE = re.compile(r"^\d{4}$")

# Australia Post Parcel Post zones (Rates Determination), grouped metro / regional / remote.
# First match wins; rates are placeholders the owner edits in Admin > Shipping.
AUSPOST = {
    "N1": "1000-2263, 2500-2530, 2555-2574, 2740-2786, 2890",
    "N2": "0200-0299, 2264-2499, 2531-2554, 2575-2647, 2649-2714, 2716, 2720-2730, 2787-2879, 2881-2889, 2891-2898, 2900-2999",
    "V1": "3000-3220, 3335-3341, 3425-3443, 3750-3811, 3910-3920, 3926-3944, 3972-3978, 3980-3983, 8000-8999",
    "V2": "3221-3334, 3342-3424, 3444-3749, 3812-3909, 3921-3925, 3945-3971, 3979, 3984-3999, 2648, 2715, 2717-2719, 2731-2739",
    "Q1": "4000-4299, 4500-4549, 9000-9299, 9400-9596, 9700-9799",
    "Q2": "4300-4449, 4550-4699, 9597-9599, 9880-9919",
    "Q3": "4450-4499, 4700-4805, 9920-9959",
    "Q4": "4806-4899, 9960-9999",
    "S1": "5000-5199, 5800-5999",
    "S2": "5200-5749, 2880",
    "W1": "6000-6214, 6800-6999",
    "W2": "6215-6699",
    "W3": "6700-6797",
    "W4": "6798-6799",
    "T1": "7000-7150, 7155-7999",
    "NT1": "0800-0999",
    "NF": "2899",
}


def parse_ranges(text: str) -> list:
    out = []
    for part in text.replace(";", ",").split(","):
        part = part.strip()
        if part:
            a, _, b = part.partition("-")
            out.append([int(a), int(b or a)])
    return out


def _group(name: str, codes: list, rate: float) -> dict:
    return {"name": name, "rate": rate, "auspost_zones": ", ".join(codes),
            "ranges": [r for c in codes for r in parse_ranges(AUSPOST[c])]}


DEFAULT_SHIPPING = {
    "id": "shipping",
    "fallback_rate": 24.95,
    "zones": [
        _group("Metro", ["N1", "V1", "Q1", "S1", "W1"], 9.95),
        _group("Regional", ["N2", "V2", "Q2", "S2"], 12.95),
        _group("Remote, WA, NT & TAS", ["Q3", "Q4", "W2", "W3", "T1", "NT1"], 16.95),
        _group("Islands (Norfolk, Christmas & Cocos)", ["NF", "W4"], 24.95),
    ],
}


class ZoneIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    rate: float = Field(ge=0, le=1000)
    ranges: List[List[int]] = Field(min_length=1, max_length=100)
    auspost_zones: str = Field("", max_length=100)

    @field_validator("ranges")
    @classmethod
    def check_ranges(cls, v):
        for r in v:
            if len(r) != 2 or not (0 <= r[0] <= r[1] <= 9999):
                raise ValueError("Each range needs a start and end postcode between 0000 and 9999")
        return v


class ShippingIn(BaseModel):
    fallback_rate: float = Field(ge=0, le=1000)
    zones: List[ZoneIn] = Field(max_length=30)


async def get_shipping_config() -> dict:
    return await db.settings.find_one({"id": "shipping"}, {"_id": 0}) or DEFAULT_SHIPPING


def zone_for(config: dict, postcode: str) -> dict:
    n = int(postcode)
    for z in config["zones"]:
        if any(a <= n <= b for a, b in z["ranges"]):
            return {"zone": z["name"], "rate": float(z["rate"])}
    return {"zone": "Other Australian postcodes", "rate": float(config["fallback_rate"])}


def valid_postcode(postcode: str) -> str:
    postcode = (postcode or "").strip()
    if not POSTCODE_RE.match(postcode):
        raise HTTPException(400, "Enter a valid 4-digit Australian postcode")
    return postcode


async def quote(postcode: str, subtotal: float) -> dict:
    found = zone_for(await get_shipping_config(), valid_postcode(postcode))
    free = subtotal >= FREE_SHIPPING_OVER
    return {"postcode": postcode.strip(), **found, "free": free, "shipping": 0.0 if free else found["rate"]}


@shipping_router.get("/shipping/quote")
async def shipping_quote(postcode: str = Query(...), subtotal: float = Query(0, ge=0)):
    return await quote(postcode, subtotal)


@shipping_router.get("/admin/shipping")
async def admin_get_shipping(_: dict = Depends(require_admin)):
    return await get_shipping_config()


@shipping_router.get("/admin/shipping/defaults")
async def admin_shipping_defaults(_: dict = Depends(require_admin)):
    return DEFAULT_SHIPPING


@shipping_router.put("/admin/shipping")
async def admin_put_shipping(body: ShippingIn, _: dict = Depends(require_admin)):
    doc = {"id": "shipping", **body.model_dump()}
    await db.settings.replace_one({"id": "shipping"}, doc, upsert=True)
    return await get_shipping_config()
