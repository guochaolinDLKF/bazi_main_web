# -*- coding: utf-8 -*-
"""
Generate the Traditional Chinese (zh-Hant) mirrors of the static pages.

Usage:
    python tools/build_hant.py

Pages are converted with OpenCC (s2twp) and a small domain-term override list,
then internal links / hreflang / language switcher / canonical URLs are rewritten.

Requires: lxml, opencc-python-reimplemented
"""
from __future__ import annotations

import re
from pathlib import Path

import opencc
from lxml import etree, html

ROOT = Path(__file__).resolve().parent.parent

PAGES = {
    "index.html": {
        "hant": "index-hant.html",
        "canonical": "https://www.ydzz.cc/",
        "canonical_hant": "https://www.ydzz.cc/index-hant.html",
    },
    "privacy.html": {
        "hant": "privacy-hant.html",
        "canonical": "https://www.ydzz.cc/privacy.html",
        "canonical_hant": "https://www.ydzz.cc/privacy-hant.html",
    },
    "terms.html": {
        "hant": "terms-hant.html",
        "canonical": "https://www.ydzz.cc/terms.html",
        "canonical_hant": "https://www.ydzz.cc/terms-hant.html",
    },
    "legal.html": {
        "hant": "legal-hant.html",
        "canonical": "https://www.ydzz.cc/legal.html",
        "canonical_hant": "https://www.ydzz.cc/legal-hant.html",
    },
}

# Domain terms that a general-purpose converter gets wrong (or that read
# better in Taiwan usage for this product).
OVERRIDES = [
    ("藏幹", "藏干"),
    ("天幹", "天干"),
    ("日幹", "日干"),
    ("法律宣告", "法律聲明"),
    ("免責宣告", "免責聲明"),
    ("宣告", "聲明"),
    ("後臺", "後台"),
    ("工作臺", "工作台"),
    ("法律檔案", "法律文件"),
    ("資訊保安", "資訊安全"),
]

TEXT_ATTRS = ("title", "alt", "aria-label", "placeholder")
META_TEXT = (
    '//meta[@name="description" or @name="keywords" '
    'or @property="og:title" or @property="og:description" '
    'or @name="twitter:title" or @name="twitter:description"]'
)

CONVERTER = opencc.OpenCC("s2twp")


def to_hant(text: str | None) -> str | None:
    if not text or not re.search(r"[\u3400-\u9fff]", text):
        return text
    out = CONVERTER.convert(text)
    for source, target in OVERRIDES:
        out = out.replace(source, target)
    return out


def convert_document(doc) -> None:
    for el in doc.iter():
        if not isinstance(el.tag, str):
            continue
        is_script = el.tag == "script"
        if is_script:
            if el.get("type") == "application/ld+json" and el.text:
                el.text = to_hant(el.text)
            continue
        if el.tag == "style":
            continue
        if el.text:
            el.text = to_hant(el.text)
        if el.tail:
            el.tail = to_hant(el.tail)
        for attr in TEXT_ATTRS:
            if attr in el.attrib:
                el.set(attr, to_hant(el.get(attr)))

    for meta in doc.xpath(META_TEXT):
        meta.set("content", to_hant(meta.get("content")))


def rewrite_links(markup: str) -> str:
    for source in ("index", "privacy", "terms", "legal"):
        markup = re.sub(
            rf'href="{source}\.html(#|")',
            rf'href="{source}-hant.html\1',
            markup,
        )
    return markup


def set_alternates(doc, meta: dict) -> None:
    for link in doc.xpath('//link[@rel="canonical"]'):
        link.set("href", meta["canonical_hant"])
    for link in doc.xpath('//link[@hreflang="zh-Hans"]'):
        link.set("href", meta["canonical"])
    for link in doc.xpath('//link[@hreflang="zh-Hant"]'):
        link.set("href", meta["canonical_hant"])
    for link in doc.xpath('//link[@hreflang="x-default"]'):
        link.set("href", meta["canonical"])
    for node in doc.xpath('//meta[@property="og:url"]'):
        node.set("content", meta["canonical_hant"])
    for node in doc.xpath('//meta[@property="og:locale"]'):
        node.set("content", "zh_TW")
    for node in doc.xpath('//meta[@property="og:locale:alternate"]'):
        node.set("content", "zh_CN")


def lang_block(simplified: str, hant: str) -> str:
    return f"""<!--LANG-->
        <a class="lang-btn" href="{simplified}" hreflang="zh-Hans" lang="zh-Hans">简</a>
        <a class="lang-btn is-active" href="{hant}" aria-current="page" hreflang="zh-Hant" lang="zh-Hant">繁</a>
        <!--/LANG-->"""


def build(source_name: str, meta: dict) -> None:
    source = ROOT / source_name
    doc = html.parse(str(source))
    doc.getroot().set("lang", "zh-Hant")
    convert_document(doc)
    set_alternates(doc, meta)

    markup = etree.tostring(
        doc, encoding="unicode", method="html", doctype="<!DOCTYPE html>"
    )
    # lxml's HTML serializer lowercases SVG attribute names; restore the two
    # camelCase attributes our inline icons rely on.
    markup = markup.replace("viewbox=", "viewBox=").replace(
        "preserveaspectratio=", "preserveAspectRatio="
    )
    markup = rewrite_links(markup)
    markup = re.sub(
        r"<!--LANG-->.*?<!--/LANG-->",
        lang_block(source_name, meta["hant"]),
        markup,
        count=1,
        flags=re.S,
    )
    out = ROOT / meta["hant"]
    out.write_text(markup, encoding="utf-8")
    print(f"wrote {out.name} ({len(markup):,} chars)")


def main() -> None:
    for source_name, meta in PAGES.items():
        build(source_name, meta)


if __name__ == "__main__":
    main()

