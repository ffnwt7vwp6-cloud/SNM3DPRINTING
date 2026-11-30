import asyncio
import os
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response

from auth import get_current_user, require_admin
from db import db
from storage import put_object, get_object

APP_NAME = os.environ["APP_NAME"]
IMAGE_MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}
DESIGN_MIME = {
    **IMAGE_MIME, "stl": "model/stl", "obj": "model/obj", "3mf": "model/3mf", "step": "model/step",
    "stp": "model/step", "pdf": "application/pdf", "zip": "application/zip",
}

uploads_router = APIRouter(prefix="/api")


async def store_upload(file: UploadFile, folder: str, allowed: dict, max_mb: int, user: dict, private: bool = False) -> dict:
    name = file.filename or ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in allowed:
        raise HTTPException(400, f"Allowed file types: {', '.join(sorted(allowed)).upper()}")
    data = await file.read()
    if len(data) > max_mb * 1024 * 1024:
        raise HTTPException(400, f"File must be under {max_mb}MB")
    path = f"{APP_NAME}/{folder}/{uuid.uuid4()}.{ext}"
    result = await asyncio.to_thread(put_object, path, data, allowed[ext])
    await db.files.insert_one({
        "id": str(uuid.uuid4()), "storage_path": result["path"], "original_filename": name,
        "content_type": allowed[ext], "size": result.get("size", len(data)), "uploaded_by": user["user_id"],
        "private": private, "is_deleted": False, "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"url": f"/api/files/{result['path']}", "filename": name, "size": len(data)}


@uploads_router.post("/admin/upload")
async def upload_product_image(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    return await store_upload(file, "products", IMAGE_MIME, 10, admin)


@uploads_router.post("/uploads/review")
async def upload_review_image(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    return await store_upload(file, "reviews", IMAGE_MIME, 10, user)


@uploads_router.post("/uploads/design")
async def upload_design(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    return await store_upload(file, "designs", DESIGN_MIME, 50, user, private=True)


@uploads_router.get("/files/{path:path}")
async def serve_file(path: str, request: Request):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not record:
        raise HTTPException(404, "File not found")
    if record.get("private"):
        user = await get_current_user(request)
        if user["role"] != "admin" and user["user_id"] != record["uploaded_by"]:
            raise HTTPException(403, "Not allowed")
    data, _ = await asyncio.to_thread(get_object, path)
    headers = {"Cache-Control": "private, max-age=300" if record.get("private") else "public, max-age=86400"}
    if record.get("private"):
        headers["Content-Disposition"] = f'attachment; filename="{record["original_filename"].replace(chr(34), "")}"'
    return Response(content=data, media_type=record["content_type"], headers=headers)
