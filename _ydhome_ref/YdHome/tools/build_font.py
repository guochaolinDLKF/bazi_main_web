# -*- coding: utf-8 -*-
"""
Build the self-hosted Noto Serif SC display subset.

The site uses a small serif subset for headings, large chart characters and
the seal; body text uses the system sans stack. If you change display copy or
add new headings, run this script again so the new characters are included.

Usage:
    python tools/build_font.py

Requires network access to fonts.googleapis.com / fonts.gstatic.com.
The generated subset is committed to assets/fonts/, so the site itself never
depends on Google Fonts at runtime.
"""
from __future__ import annotations

import re
import urllib.parse
import urllib.request
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parent.parent
PAGES = [
    "index.html", "index-hant.html",
    "privacy.html", "privacy-hant.html",
    "terms.html", "terms-hant.html",
    "legal.html", "legal-hant.html",
]

SERIF_CLASSES = (
    "hero-title", "hero-accent", "section-title", "step-title", "step-num",
    "brand-name", "dl-name", "about-name", "final-title", "legal-title",
    "company-seal", "classic", "pillar-char", "app-gan", "app-zhi",
    "app-title", "reading", "tab", "luck-item",
)

BASE_CHARS = (
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    " ·—…“”‘’《》、，。：；！？（）【】·.,:;!?()[]-—/%"
)


def collect_chars() -> str:
    chars = set(BASE_CHARS)
    for name in PAGES:
        path = ROOT / name
        if not path.exists():
            continue
        doc = html.parse(str(path))
        nodes = []
        for tag in ("h1", "h2", "h3", "h4"):
            nodes.extend(doc.xpath(f"//{tag}"))
        for cls in SERIF_CLASSES:
            nodes.extend(doc.xpath(
                f"//*[contains(concat(' ', normalize-space(@class), ' '), ' {cls} ')]"
            ))
        for node in nodes:
            chars.update(node.text_content())
    chars = {c for c in chars if c.strip() and ord(c) > 31}
    return "".join(sorted(chars))


def main() -> None:
    text = collect_chars()
    print("unique chars:", len(text))

    url = (
        "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400..700"
        "&display=swap&text=" + urllib.parse.quote(text, safe="")
    )
    request = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                      "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
    })
    css = urllib.request.urlopen(request, timeout=60).read().decode("utf-8")
    match = re.search(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", css)
    if not match:
        raise RuntimeError("No font URL returned by Google Fonts")

    out = ROOT / "assets" / "fonts" / "noto-serif-sc-subset.woff2"
    out.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(match.group(1), timeout=120) as response:
        data = response.read()
    out.write_bytes(data)
    (out.parent / "subset-chars.txt").write_text(text, encoding="utf-8")
    print(f"wrote {out} ({len(data):,} bytes)")


if __name__ == "__main__":
    main()
