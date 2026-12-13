"""company_context (used by every drafting prompt) carries the profile voice and the brand context."""

import uuid

import psycopg

from warmgraph.config import settings


async def test_company_context_includes_profile_voice_and_brand():
    from warmgraph.db import close_pools, tenant
    from warmgraph.signals.ai import company_context
    tag = uuid.uuid4().hex[:6]
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        ws = conn.execute("insert into core.workspaces (name, slug, website_url, domain) values (%s,%s,%s,%s) returning id",
                          ("Brnd", f"brnd-ctx-{tag}", f"https://brnd-ctx-{tag}.dev", f"brnd-ctx-{tag}.dev")).fetchone()[0]
        conn.execute("insert into company.profiles (workspace_id, product_name, voice, missing) values (%s,'Quill','Plain and exact','{Multi-region}')", (ws,))
        conn.execute("insert into company.brand_terms (workspace_id, kind, term) values (%s,'avoid','game-changing')", (ws,))
    try:
        async with tenant(ws) as conn:
            text = await company_context(conn)
        assert "Product: Quill" in text and "Voice: Plain and exact" in text and "never claim these): Multi-region" in text
        assert '"game-changing"' in text and 'Say "Quill", not "we"' in text
    finally:
        await close_pools()
        with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
            conn.execute("delete from core.workspaces where id = %s", (ws,))


async def test_fetch_site_reads_homepage_and_css():
    import httpx
    import respx

    from warmgraph.brand import clean_draft, fetch_site, heuristic_draft
    html = ('<html><head><title>Quill | Fast notes</title><meta name="description" content="Notes that sync.">'
            '<link rel="stylesheet" href="/main.css"><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500" rel="stylesheet">'
            '<style>:root{--brand:#7c3aed}</style></head><body><h1>Quill</h1><script>var x="#ffffff"</script></body></html>')
    with respx.mock(assert_all_called=False) as mock:
        mock.get("https://quill.test/").mock(return_value=httpx.Response(200, html=html))
        mock.get("https://quill.test/main.css").mock(return_value=httpx.Response(200, text="a{color:#7C3AED} .x{background:#f59e0b} body{font-family:Inter,sans-serif}"))
        site = await fetch_site("quill.test")
    assert site["title"] == "Quill | Fast notes" and site["description"] == "Notes that sync."
    assert site["palette"][0]["hex"] == "#7c3aed" and site["palette"][0]["var"] == "brand"
    assert "Space Grotesk" in site["fonts"] and "Inter" in site["fonts"]
    assert "#ffffff" not in [p["hex"] for p in site["palette"]]           # script text is ignored
    d = clean_draft(heuristic_draft(site))
    assert d["product_name"] == "Quill" and d["colors"][0] == {"role": "primary", "name": "Primary", "light": "#7c3aed", "dark": "#7c3aed"}
