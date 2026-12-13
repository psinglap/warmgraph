"""Encryption for stored connection secrets (API keys, OAuth tokens)."""

import base64
import hashlib
import json
from typing import Any

from cryptography.fernet import Fernet

from .config import settings


def _fernet() -> Fernet:
    key = settings().fernet_key
    if not key:
        if settings().env != "dev":
            raise RuntimeError("WG_FERNET_KEY must be set outside dev")
        key = base64.urlsafe_b64encode(hashlib.sha256(settings().jwt_secret.encode()).digest()).decode()
    return Fernet(key.encode())


def seal(secret: dict[str, Any]) -> bytes:
    return _fernet().encrypt(json.dumps(secret).encode())


def unseal(blob: bytes | memoryview | None) -> dict[str, Any]:
    if not blob:
        return {}
    return json.loads(_fernet().decrypt(bytes(blob)).decode())


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
