"""Brand context (00b) and the customer profile (00). The profile has no approval step; brand edits are logged."""

from __future__ import annotations

from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ... import brand
from ...auth import Context, Ctx
from ...db import fetch_one, tenant
from ...llm.router import NoModelConfigured, complete

router = APIRouter(tags=["brand"])


def _editor(c: Ctx) -> None:
    c.need("draft")
    if c.role == "viewer":
        raise HTTPException(403, "Viewers can't change the brand")


# ─────────────────────────────────────────────────────────── brand

@router.get("/brand")
async def get_brand(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await brand.get_brand(conn)


@router.get("/brand/context")
async def get_brand_context(c: Ctx = Context):
    """The brand as the prompt text every writing task reads first."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        return {"text": await brand.brand_context(conn)}


class BrandIn(BaseModel):
    narrative: str | None = None
    voice: str | None = None
    voice_good: str | None = None
    voice_bad: str | None = None
    logo_rules: str | None = None
    image_style: str | None = None
    sources: str | None = None


@router.patch("/brand")
async def update_brand(b: BrandIn, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        changed = await brand.update_brand(conn, c.workspace_id, c.user_id, b.model_dump(exclude_none=True))
    return {"changed": changed}


class TermIn(BaseModel):
    kind: Literal["name", "avoid"]
    term: str = Field(min_length=1, max_length=200)
    note: str | None = None


KIND_LABEL = {"name": "Name", "avoid": "Word to avoid"}


@router.post("/brand/terms")
async def add_term(t: TermIn, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        row = await fetch_one(conn, """insert into company.brand_terms (workspace_id, kind, term, note, position)
                  values (%s,%s,%s,%s,(select coalesce(max(position), 0) + 1 from company.brand_terms where kind = %s::company.brand_term_kind))
                  on conflict (workspace_id, kind, term) do update set note = excluded.note returning id""",
                              (c.workspace_id, t.kind, t.term.strip(), (t.note or "").strip() or None, t.kind))
        await brand.log_change(conn, c.workspace_id, c.user_id, f"{KIND_LABEL[t.kind]} added: {t.term.strip()}"
                               + (f" ({t.note.strip()})" if t.note and t.note.strip() else ""))
        await brand._touch(conn, c.workspace_id)
    return row


class TermPatch(BaseModel):
    term: str | None = None
    note: str | None = None


@router.patch("/brand/terms/{term_id}")
async def update_term(term_id: UUID, t: TermPatch, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "select kind::text, term, note from company.brand_terms where id = %s", (term_id,))
        if not old:
            raise HTTPException(404, "Not found")
        term = (t.term if t.term is not None else old["term"]).strip()
        note = (t.note if t.note is not None else old["note"] or "").strip() or None
        if not term:
            raise HTTPException(400, "The word can't be empty")
        await conn.execute("update company.brand_terms set term = %s, note = %s where id = %s", (term, note, term_id))
        await brand.log_change(conn, c.workspace_id, c.user_id, f"{KIND_LABEL[old['kind']]} changed: {old['term']} → {term}"
                               + (f" ({note})" if note else ""))
        await brand._touch(conn, c.workspace_id)
    return {"updated": True}


@router.delete("/brand/terms/{term_id}")
async def delete_term(term_id: UUID, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "delete from company.brand_terms where id = %s returning kind::text, term", (term_id,))
        if old:
            await brand.log_change(conn, c.workspace_id, c.user_id, f"{KIND_LABEL[old['kind']]} removed: {old['term']}")
            await brand._touch(conn, c.workspace_id)
    return {"deleted": bool(old)}


class ColorIn(BaseModel):
    role: Literal["primary", "accent", "status", "neutral"]
    name: str = Field(min_length=1, max_length=80)
    light: str
    dark: str


def _hexes(col: ColorIn) -> tuple[str, str]:
    try:
        return brand.norm_hex(col.light), brand.norm_hex(col.dark)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/brand/colors")
async def add_color(col: ColorIn, c: Ctx = Context):
    _editor(c)
    light, dark = _hexes(col)
    async with tenant(c.workspace_id, c.user_id) as conn:
        row = await fetch_one(conn, """insert into company.brand_colors (workspace_id, role, name, light, dark, position)
                  values (%s,%s,%s,%s,%s,(select coalesce(max(position), 0) + 1 from company.brand_colors)) returning id""",
                              (c.workspace_id, col.role, col.name.strip(), light, dark))
        await brand.log_change(conn, c.workspace_id, c.user_id, f"Colour added: {col.name.strip()} ({col.role}) {light} light, {dark} dark")
        await brand._touch(conn, c.workspace_id)
    return row


@router.put("/brand/colors/{color_id}")
async def update_color(color_id: UUID, col: ColorIn, c: Ctx = Context):
    _editor(c)
    light, dark = _hexes(col)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "select name, light, dark, role::text from company.brand_colors where id = %s", (color_id,))
        if not old:
            raise HTTPException(404, "Not found")
        await conn.execute("update company.brand_colors set role = %s, name = %s, light = %s, dark = %s where id = %s",
                           (col.role, col.name.strip(), light, dark, color_id))
        await brand.log_change(conn, c.workspace_id, c.user_id,
                               f"Colour changed: {old['name']} ({old['role']}) {old['light']}/{old['dark']} → {col.name.strip()} ({col.role}) {light}/{dark}")
        await brand._touch(conn, c.workspace_id)
    return {"updated": True}


@router.delete("/brand/colors/{color_id}")
async def delete_color(color_id: UUID, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "delete from company.brand_colors where id = %s returning name", (color_id,))
        if old:
            await brand.log_change(conn, c.workspace_id, c.user_id, f"Colour removed: {old['name']}")
            await brand._touch(conn, c.workspace_id)
    return {"deleted": bool(old)}


class AssetIn(BaseModel):
    kind: Literal["logo_light", "logo_dark", "font"]
    name: str = Field(min_length=1, max_length=120)
    url: str | None = None
    value: str | None = None      # logo: where to use it; font: headings / body / code


def _url(u: str | None) -> str | None:
    u = (u or "").strip()
    if u and not u.startswith(("https://", "http://")):
        raise HTTPException(422, "Links must start with https://")
    return u or None


ASSET_LABEL = {"logo_light": "Logo (light backgrounds)", "logo_dark": "Logo (dark backgrounds)", "font": "Font"}


@router.post("/brand/assets")
async def add_asset(a: AssetIn, c: Ctx = Context):
    """Logos and fonts are links (files stay where the owner keeps them; never redrawn)."""
    _editor(c)
    url = _url(a.url)
    if a.kind != "font" and not url:
        raise HTTPException(422, "Add the link to the logo file")
    async with tenant(c.workspace_id, c.user_id) as conn:
        row = await fetch_one(conn, """insert into company.brand_assets (workspace_id, kind, name, url, value)
                                       values (%s,%s,%s,%s,%s) returning id""",
                              (c.workspace_id, a.kind, a.name.strip(), url, (a.value or "").strip() or None))
        await brand.log_change(conn, c.workspace_id, c.user_id, f"{ASSET_LABEL[a.kind]} added: {a.name.strip()}")
        await brand._touch(conn, c.workspace_id)
    return row


@router.put("/brand/assets/{asset_id}")
async def update_asset(asset_id: UUID, a: AssetIn, c: Ctx = Context):
    _editor(c)
    url = _url(a.url)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, """update company.brand_assets set kind = %s, name = %s, url = %s, value = %s
                                       where id = %s and kind in ('logo_light','logo_dark','font') returning id""",
                              (a.kind, a.name.strip(), url, (a.value or "").strip() or None, asset_id))
        if not old:
            raise HTTPException(404, "Not found")
        await brand.log_change(conn, c.workspace_id, c.user_id, f"{ASSET_LABEL[a.kind]} changed: {a.name.strip()}")
        await brand._touch(conn, c.workspace_id)
    return {"updated": True}


@router.delete("/brand/assets/{asset_id}")
async def delete_asset(asset_id: UUID, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "delete from company.brand_assets where id = %s and kind in ('logo_light','logo_dark','font') returning kind::text, name",
                              (asset_id,))
        if old:
            await brand.log_change(conn, c.workspace_id, c.user_id, f"{ASSET_LABEL[old['kind']]} removed: {old['name']}")
            await brand._touch(conn, c.workspace_id)
    return {"deleted": bool(old)}


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@router.post("/brand/changes")
async def add_change_note(n: NoteIn, c: Ctx = Context):
    """A correction the owner made elsewhere (e.g. in a review), recorded as a dated line."""
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        await brand.log_change(conn, c.workspace_id, c.user_id, n.text.strip())
    return {"added": True}


@router.post("/brand/suggest")
async def suggest_brand(c: Ctx = Context):
    """Draft names, narrative, voice, colours and fonts from the company's homepage and CSS. Nothing is saved."""
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        url = (await fetch_one(conn, "select website_url from core.workspaces where id = %s", (c.workspace_id,)) or {}).get("website_url")
    if not url:
        raise HTTPException(400, "Add your website first")
    try:
        site = await brand.fetch_site(url)
    except httpx.HTTPError:
        raise HTTPException(502, f"Couldn't read {url}. Try again, or fill the brand in by hand.")
    draft = brand.heuristic_draft(site)
    used_model = False
    palette = "\n".join(f"{p['hex']} used {p['count']}×" + (f" (--{p['var']})" if p["var"] else "") for p in site["palette"])
    prompt = (f"URL: {site['url']}\nTitle: {site['title']}\nDescription: {site['description']}\nSite name: {site['site_name']}\n"
              f"Palette from CSS:\n{palette or '(none found)'}\nFonts from CSS: {', '.join(site['fonts']) or '(none found)'}\n\n"
              f"Page text:\n{site['text']}")
    async with tenant(c.workspace_id, c.user_id) as conn:
        try:
            res = await complete(conn, c.workspace_id, "classify", brand.SUGGEST_RULES, prompt, schema=brand.SUGGEST_SCHEMA, max_tokens=2500)
            draft = {**draft, **{k: v for k, v in res.data.items() if v}}
            used_model = True
        except NoModelConfigured:
            pass
    return {"draft": brand.clean_draft(draft), "palette": site["palette"], "fonts_found": site["fonts"], "used_model": used_model,
            "source": site["url"]}


# ─────────────────────────────────────────────────────────── profile (no approval step)

class StandardLine(BaseModel):
    topic: str
    text: str


class ProfileIn(BaseModel):
    product_name: str | None = None
    open_source_relation: str | None = None
    category: str | None = None
    one_liner: str | None = None
    product_type: str | None = None
    strong_today: list[str] | None = None
    missing: list[str] | None = None
    own_repos: list[str] | None = None
    own_benchmarks: list[str] | None = None
    regions: list[str] | None = None
    voice: str | None = None
    standard_lines: list[StandardLine] | None = None


@router.get("/profile")
async def get_profile(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await brand.get_profile(conn)


@router.put("/profile")
async def update_profile(p: ProfileIn, c: Ctx = Context):
    _editor(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "select product_name from company.profiles where workspace_id = %s", (c.workspace_id,)) or {}
        try:
            await brand.update_profile(conn, c.workspace_id, p.model_dump(exclude={"standard_lines"}),
                                       [s.model_dump() for s in p.standard_lines] if p.standard_lines is not None else None)
        except ValueError as e:
            raise HTTPException(422, str(e))
        new = (p.product_name or "").strip() or None
        if p.product_name is not None and new != old.get("product_name"):   # a name change is a brand change
            await brand.log_change(conn, c.workspace_id, c.user_id, f"Product name: {old.get('product_name') or '(none)'} → {new or '(none)'}")
    return {"updated": True}
