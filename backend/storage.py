import os

import requests

STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
_storage_key = None


def init_storage(force: bool = False) -> str:
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def _request(method: str, path: str, headers: dict | None = None, **kwargs):
    for attempt in range(2):
        key = init_storage(force=attempt > 0)
        resp = requests.request(method, f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key, **(headers or {})}, timeout=120, **kwargs)
        if resp.status_code != 404 or attempt:
            resp.raise_for_status()
            return resp
    return resp


def put_object(path: str, data: bytes, content_type: str) -> dict:
    return _request("PUT", path, data=data, headers={"Content-Type": content_type}).json()


def get_object(path: str):
    resp = _request("GET", path)
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")
