#!/usr/bin/env python3
"""Free YouTube search for live signals (backup for the cloud routine).

Reads YOUTUBE_API_KEY and YT_QUERIES from the environment (run.sh loads them from
~/.config/warmgraph/signals.env) and prints candidate videos from the last 72 hours as JSON.
Uses about 100 units per query plus 1 per 50 videos, out of the 10,000 free daily units.
The key is never printed or passed to Claude.

YT_QUERIES: search queries separated by "|", for example
    YT_QUERIES='"your product"|"your category" tutorial|"competitor alternative"'
If YT_QUERIES is empty, the QUERIES list below is used (fill in your own).
"""
import datetime as dt, json, os, urllib.error, urllib.parse, urllib.request

BASE = "https://www.googleapis.com/youtube/v3/"
KEY = os.environ.get("YOUTUBE_API_KEY", "").strip()
QUERIES = ['"{{PRODUCT}}"', '"{{CATEGORY_PHRASE}}"', '"{{CATEGORY_PHRASE}} alternative"', '{{COMPETITOR}} vs']
_env = os.environ.get("YT_QUERIES", "").strip()
if _env:
    QUERIES = [q.strip() for q in _env.split("|") if q.strip()]


def call(path, **params):
    params["key"] = KEY
    url = BASE + path + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def main():
    if not KEY:
        print(json.dumps({"status": "failed", "reason": "no key"})); return
    if any("{{" in q for q in QUERIES):
        print(json.dumps({"status": "failed", "reason": "YT_QUERIES not set and QUERIES still has placeholders"})); return
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=72)).strftime("%Y-%m-%dT%H:%M:%SZ")
    found = {}
    try:
        for q in QUERIES:
            d = call("search", part="snippet", q=q, type="video", order="date", maxResults=15,
                     publishedAfter=since, relevanceLanguage="en")
            for i in d.get("items", []):
                found.setdefault(i["id"]["videoId"], {"query": q, "snippet": i["snippet"]})
        out = []
        ids = list(found)
        for n in range(0, len(ids), 50):
            for v in call("videos", part="statistics", id=",".join(ids[n:n + 50])).get("items", []):
                s, st = found[v["id"]]["snippet"], v.get("statistics", {})
                out.append({"url": "https://www.youtube.com/watch?v=" + v["id"], "title": s["title"],
                            "channel": s["channelTitle"], "published": s["publishedAt"],
                            "description": s["description"][:200], "views": int(st.get("viewCount", 0)),
                            "likes": int(st.get("likeCount", 0)), "comments": int(st.get("commentCount", 0))})
        print(json.dumps({"status": "ok", "videos": out}, ensure_ascii=False))
    except urllib.error.HTTPError as e:
        print(json.dumps({"status": "failed", "reason": "HTTP %s" % e.code}))
    except Exception as e:
        print(json.dumps({"status": "failed", "reason": type(e).__name__}))


main()
