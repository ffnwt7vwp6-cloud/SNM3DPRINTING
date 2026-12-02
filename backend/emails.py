import ipaddress
import logging
import os
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx

from db import db

logger = logging.getLogger(__name__)

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "S&M Printing")
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO")

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} ≠ real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str) -> str | None:
    if not EMAIL_KEY:
        return None
  
    _assert_safe_email(subject, html)
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": EMAIL_KEY}, json=payload)
    if resp.status_code >= 400:
        try:
            info = resp.json()
        except ValueError:
            info = {}
        if info.get("code") in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            logger.warning("Email paused: %s (%s): %s", info.get("code"), resp.status_code, info.get("message", ""))
        else:
            logger.error("Email send failed: %s %s", resp.status_code, resp.text)
        return None
    return resp.json().get("id")


def _account_link(app_url: str | None) -> str:
    if not app_url or not app_url.startswith("https://"):
        return "Sign in to your account on our website to track it."
    return f'<a href="{escape(app_url)}/account" style="color:#0891b2;font-weight:bold">View your order</a>'


def _wrap(title: str, inner: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f8">'
        '<tr><td align="center" style="padding:32px 12px">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px">'
        f'<tr><td style="background:#07080C;padding:20px 28px;border-radius:12px 12px 0 0;font-family:Arial,sans-serif;'
        f'font-size:20px;font-weight:bold;color:#ffffff">SNM<span style="color:#00F0FF">3D</span>PRINTING</td></tr>'
        f'<tr><td style="padding:28px;font-family:Arial,sans-serif;color:#111827;font-size:15px;line-height:1.6">'
        f'<h2 style="margin:0 0 16px;font-size:22px">{title}</h2>{inner}'
        f'<p style="margin-top:28px;font-size:12px;color:#888">Sent by {escape(EMAIL_FROM_NAME)}. '
        'We never ask for your password or card details by email.</p></td></tr></table></td></tr></table>'
    )


def _items_table(order: dict) -> str:
    rows = "".join(
        f'<tr><td style="padding:6px 0">{i["quantity"]} × {escape(i["name"])}'
        f'{" — " + escape(i["color"]) if i.get("color") else ""}'
        f'{" — &quot;" + escape(i["note"]) + "&quot;" if i.get("note") else ""}</td>'
        f'<td align="right" style="padding:6px 0">A${i["price"] * i["quantity"]:.2f}</td></tr>'
        for i in order["items"]
    )
    total = order.get("amount_paid") or order["total"]
    return (f'<table role="presentation" width="100%" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin:16px 0">{rows}'
            f'<tr><td style="padding:8px 0;font-weight:bold">Total paid</td><td align="right" style="padding:8px 0;font-weight:bold">A${total:.2f}</td></tr></table>')


async def _send_order_email(order_id: str, flag: str, subject: str, title: str, intro):
    order = await db.orders.find_one_and_update({"id": order_id, flag: {"$exists": False}}, {"$set": {flag: "sending"}}, projection={"_id": 0})
    if not order:
        return
    try:
        html = _wrap(title, f'<p>Hi {escape(order.get("name") or "there")},</p><p>{intro(order) if callable(intro) else intro}</p>'
                            f'<p style="font-size:13px;color:#555">Order #{escape(order_id[:8].upper())}</p>'
                            f'{_items_table(order)}<p>{_account_link(order.get("app_url"))}</p>')
        email_id = await send_email(to=order["email"], subject=subject, html=html)
        if email_id:
            await db.orders.update_one({"id": order_id}, {"$set": {flag: email_id}})
            return
    except Exception as e:
        logger.error("Order email (%s) failed for %s: %s", flag, order_id, e)
    await db.orders.update_one({"id": order_id}, {"$unset": {flag: ""}})


async def send_order_confirmation(order_id: str):
    await _send_order_email(order_id, "confirmation_email_id", f"Your {EMAIL_FROM_NAME} order is confirmed",
                            "Order confirmed", "Thanks for your order! It's queued for printing and we'll email you again when it ships.")


async def send_order_shipped(order_id: str):
    await _send_order_email(order_id, "shipped_email_id", f"Your {EMAIL_FROM_NAME} order has shipped",
                            "Your order is on its way", _shipped_intro)


def _shipped_intro(order: dict) -> str:
    text = "Good news - your prints have left the workshop and are on their way to you."
    if order.get("tracking_number"):
        carrier = f'{escape(order["carrier"])} ' if order.get("carrier") else ""
        text += f'<br><br>Tracking: <strong>{carrier}{escape(order["tracking_number"])}</strong>'
    return text


async def send_quote_alert(quote: dict):
    settings = await db.settings.find_one({"id": "store"}, {"_id": 0}) or {}
    to = settings.get("notify_email")
    if not to:
        logger.info("Quote alert skipped: no owner notify_email set")
        return
    try:
        files = ", ".join(escape(f["filename"]) for f in quote["files"])
        html = _wrap("New custom quote request",
                     f'<p><strong>{escape(quote.get("name") or "")}</strong> ({escape(quote["email"])}) asked for a quote.</p>'
                     f'<p style="background:#f4f5f8;padding:12px 16px;border-radius:8px">{escape(quote["description"])}</p>'
                     f'<p>Quantity: {quote["quantity"]}' + (f' · Colour: {escape(quote["color"])}' if quote.get("color") else "") + f'<br>Files: {files}</p>'
                     + (f'<p><a href="{escape(quote["app_url"])}/admin" style="color:#0891b2;font-weight:bold">Open the admin dashboard</a></p>' if str(quote.get("app_url", "")).startswith("https://") else ""))
        await send_email(to=to, subject=f"New quote request from {quote.get('name') or quote['email']}", html=html)
    except Exception as e:
        logger.error("Quote alert failed for %s: %s", quote.get("id"), e)


async def send_quote_ready(quote: dict):
    try:
        html = _wrap("Your custom print quote is ready",
                     f'<p>Hi {escape(quote.get("name") or "there")},</p>'
                     f'<p>We\'ve reviewed your design request and quoted <strong>A${quote["quote_price"]:.2f}</strong>.</p>'
                     + (f'<p style="background:#f4f5f8;padding:12px 16px;border-radius:8px">{escape(quote["admin_message"])}</p>' if quote.get("admin_message") else "")
                     + f'<p>{_account_link(quote.get("app_url"))}</p><p>You can accept and pay for the quote from your account.</p>')
        await send_email(to=quote["email"], subject=f"Your {EMAIL_FROM_NAME} quote is ready", html=html)
    except Exception as e:
        logger.error("Quote email failed for %s: %s", quote.get("id"), e)
