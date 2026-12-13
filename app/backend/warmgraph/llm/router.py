"""Model router.

`complete(conn, workspace_id, task, system, prompt, schema=...)` picks the model for the task from
ops.model_routes (workspace override first, then the platform default), uses the workspace's own key
when it has a BYOK connection, falls back down the route list on failure, and records every call in
ops.usage_events.

Tasks: classify (quality gate, ICP judge), draft (replies, outreach), long (posts), research (map).
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import anthropic
import httpx
from psycopg import AsyncConnection

from ..config import settings
from ..crypto import unseal
from ..db import fetch, fetch_one

log = logging.getLogger(__name__)

# USD per million tokens (input, output, cache read). Anthropic list prices; open-model prices are estimates.
PRICES: dict[str, tuple[float, float, float]] = {
    "claude-haiku-5-5": (0.10, 0.50, 0.01),
    "claude-sonnet-5-5": (2.00, 10.00, 0.10),
    "claude-opus-5-5": (4.00, 20.00, 0.20),
    "gpt-oss-120b": (0.25, 0.69, 0.25),            # Cerebras
    "openai/gpt-oss-120b": (0.15, 0.60, 0.15),     # Groq / OpenRouter
    "gpt-oss:20b": (0.0, 0.0, 0.0),                # local Ollama
}
OPENAI_COMPATIBLE = {
    "cerebras": "https://api.cerebras.ai/v1/chat/completions",
    "groq": "https://api.groq.com/openai/v1/chat/completions",
    "openrouter": "https://openrouter.ai/api/v1/chat/completions",
    "ollama": "",                                  # filled from WG_OLLAMA_URL
}
# Effort per task: cheap and fast for classification, more for writing.
EFFORT = {"classify": "low", "draft": "medium", "long": "medium", "research": "high"}


class NoModelConfigured(RuntimeError):
    """No route for this task has a usable key. Callers fall back to rules or leave work for 'My Claude'."""


@dataclass
class Result:
    text: str
    data: Any
    provider: str
    model: str
    input_tokens: int
    cached_tokens: int
    output_tokens: int
    cost_usd: float
    is_byok: bool


async def _routes(conn: AsyncConnection, workspace_id: UUID | str, task: str) -> list[dict]:
    mode = (await fetch_one(conn, "select model_mode from core.workspaces where id = %s", (workspace_id,)) or {}).get("model_mode", "economy")
    rows = await fetch(conn, """
        select provider, model, priority, workspace_id is not null as is_override
        from ops.model_routes where task = %s and mode = %s and (workspace_id = %s or workspace_id is null)
        order by (workspace_id is null), priority""", (task, mode, workspace_id))
    overrides = [r for r in rows if r["is_override"]]
    routes = overrides or rows
    # Open models are the default; once the workspace connects its own Anthropic key, Claude goes first.
    if not overrides and await claude_connected(conn):
        routes = sorted(routes, key=lambda r: r["provider"] != "anthropic")
    return routes


async def claude_connected(conn: AsyncConnection) -> bool:
    return bool(await fetch_one(conn, """select 1 from integrations.connections
                                         where provider = 'anthropic' and is_byok and status = 'active' limit 1"""))


async def _key_for(conn: AsyncConnection, provider: str) -> tuple[str, bool]:
    """Workspace BYOK key first (RLS limits this to the current workspace), then the platform key."""
    if provider == "ollama":                         # local server, no key and no BYOK row
        return ("ollama" if settings().ollama_url else ""), False
    row = await fetch_one(conn, """select secret_encrypted from integrations.connections
                                   where provider = %s and is_byok and status = 'active'
                                   order by updated_at desc limit 1""", (provider,))
    if row:
        key = unseal(row["secret_encrypted"]).get("api_key", "")
        if key:
            return key, True
    platform = {"anthropic": settings().anthropic_api_key, "cerebras": settings().cerebras_api_key,
                "groq": settings().groq_api_key, "openrouter": settings().openrouter_api_key}.get(provider, "")
    return platform, False


def _cost(model: str, inp: int, cached: int, out: int) -> float:
    pi, po, pc = PRICES.get(model, (0.0, 0.0, 0.0))
    return round((inp * pi + cached * pc + out * po) / 1_000_000, 6)


async def _anthropic(key: str, model: str, task: str, system: str, prompt: str,
                     schema: dict | None, max_tokens: int) -> tuple[str, int, int, int]:
    client = anthropic.AsyncAnthropic(api_key=key)
    output_config: dict[str, Any] = {"effort": EFFORT.get(task, "medium")}
    if schema:
        output_config["format"] = {"type": "json_schema", "schema": schema}
    kwargs: dict[str, Any] = dict(
        model=model, max_tokens=max_tokens,
        cache_control={"type": "ephemeral"},          # caches the stable system prompt (playbook, rules)
        system=system,
        messages=[{"role": "user", "content": prompt}],
        output_config=output_config,
    )
    if model.startswith(("claude-sonnet-5-5", "claude-opus-5-5")):
        # Server-side fallback when a safety classifier declines (Haiku has no server-side fallback).
        resp = await client.beta.messages.create(betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
    else:
        resp = await client.messages.create(**kwargs)
    if resp.stop_reason == "refusal":
        raise RuntimeError("model declined the request")
    text = next((b.text for b in resp.content if b.type == "text"), "")
    u = resp.usage
    return text, u.input_tokens, (u.cache_read_input_tokens or 0), u.output_tokens


async def _openai_compatible(provider: str, key: str, model: str, system: str, prompt: str,
                             schema: dict | None, max_tokens: int) -> tuple[str, int, int, int]:
    body: dict[str, Any] = {"model": model, "max_tokens": max_tokens, "temperature": 0.1,
                            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}]}
    if schema:
        body["response_format"] = {"type": "json_object"}
        body["messages"][0]["content"] += "\n\nReply with JSON only, matching this schema:\n" + json.dumps(schema)
    async with httpx.AsyncClient(timeout=180) as http:
        url = OPENAI_COMPATIBLE[provider] or settings().ollama_url.rstrip("/") + "/v1/chat/completions"
        r = await http.post(url, json=body, headers={"Authorization": f"Bearer {key}"})
        r.raise_for_status()
        d = r.json()
    u = d.get("usage") or {}
    return d["choices"][0]["message"]["content"], u.get("prompt_tokens", 0), 0, u.get("completion_tokens", 0)


def _parse_json(text: str) -> Any:
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start >= 0 and end > start:
            return json.loads(text[start:end + 1])
        raise


async def complete(conn: AsyncConnection, workspace_id: UUID | str, task: str, system: str, prompt: str,
                   schema: dict | None = None, max_tokens: int = 4000, job_run_id: UUID | None = None) -> Result:
    errors: list[str] = []
    for route in await _routes(conn, workspace_id, task):
        provider, model = route["provider"], route["model"]
        key, is_byok = await _key_for(conn, provider)
        if not key:
            errors.append(f"{provider}: no key")
            continue
        try:
            if provider == "anthropic":
                text, inp, cached, out = await _anthropic(key, model, task, system, prompt, schema, max_tokens)
            elif provider in OPENAI_COMPATIBLE:
                text, inp, cached, out = await _openai_compatible(provider, key, model, system, prompt, schema, max_tokens)
            else:
                errors.append(f"{provider}: unsupported")
                continue
            data = _parse_json(text) if schema else None
        except Exception as e:  # try the next route
            log.warning("model %s/%s failed: %s", provider, model, e)
            errors.append(f"{provider}/{model}: {e}")
            continue
        cost = 0.0 if is_byok else _cost(model, inp, cached, out)
        await conn.execute("""insert into ops.usage_events (workspace_id, job_run_id, task, provider, model,
                              input_tokens, cached_tokens, output_tokens, cost_usd, is_byok)
                              values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                           (workspace_id, job_run_id, task, provider, model, inp, cached, out, cost, is_byok))
        return Result(text, data, provider, model, inp, cached, out, cost, is_byok)
    raise NoModelConfigured("; ".join(errors) or f"no route for task {task}")
