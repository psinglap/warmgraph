"""Sessions.

The web app signs people in with Google (Auth.js). Its server then calls POST /v1/auth/session with the
shared internal secret; the API upserts the user and returns a signed token. Every later call carries
`Authorization: Bearer <token>` and `X-Workspace-Id`.

MCP clients and scripts use workspace API keys (`wg_...`) with scopes read / draft / publish.
"""

from __future__ import annotations

import secrets
import time
from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, Header, HTTPException

from .config import settings
from .crypto import hash_token
from .db import fetch_one, owner

ALGO = "HS256"


def issue(user_id: str, email: str, ttl_s: int = 60 * 60 * 24 * 14) -> str:
    now = int(time.time())
    return jwt.encode({"sub": user_id, "email": email, "iat": now, "exp": now + ttl_s}, settings().jwt_secret, algorithm=ALGO)


def new_api_key() -> str:
    return "wg_" + secrets.token_urlsafe(32)


@dataclass
class Ctx:
    user_id: UUID | None
    workspace_id: UUID
    role: str
    scopes: set[str]

    def need(self, scope: str) -> None:
        if scope not in self.scopes:
            raise HTTPException(403, f"This key can't {scope}.")


async def current_user(authorization: str = Header(default="")) -> dict:
    token = authorization.removeprefix("Bearer ").strip()
    if not token or token.startswith("wg_"):
        raise HTTPException(401, "Sign in required")
    try:
        claims = jwt.decode(token, settings().jwt_secret, algorithms=[ALGO])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired, sign in again")
    return {"id": claims["sub"], "email": claims["email"]}


async def ctx(authorization: str = Header(default=""), x_workspace_id: str = Header(default="")) -> Ctx:
    token = authorization.removeprefix("Bearer ").strip()
    if token.startswith("wg_"):
        async with owner() as conn:
            row = await fetch_one(conn, """select workspace_id, scopes from core.api_keys
                                           where key_hash = %s and revoked_at is null""", (hash_token(token),))
            if not row:
                raise HTTPException(401, "Unknown or revoked API key")
            await conn.execute("update core.api_keys set last_used_at = now() where key_hash = %s", (hash_token(token),))
        return Ctx(None, row["workspace_id"], "member", set(row["scopes"]))
    user = await current_user(authorization)
    if not x_workspace_id:
        raise HTTPException(400, "Choose a workspace")
    async with owner() as conn:
        m = await fetch_one(conn, "select role::text from core.workspace_members where workspace_id = %s and user_id = %s",
                            (x_workspace_id, user["id"]))
    if not m:
        raise HTTPException(403, "You're not a member of this workspace")
    scopes = {"read", "draft", "publish"} if m["role"] != "viewer" else {"read"}
    return Ctx(UUID(user["id"]), UUID(x_workspace_id), m["role"], scopes)


Context = Depends(ctx)
