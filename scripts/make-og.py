#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""og:image PNG 만들기 — 페이지마다 다른 1200x630 명판.
   dist/og/home.png · dist/og/stats.png · dist/og/c/{key}.png (635) · dist/og/b/{slug}.png (547)

   명판 느낌: 종이(#F6F2EA) 바탕 · 먹(#1B1B18) 글자 · 인주(#C2412B) 도장 하나.
   실행: python3 scripts/make-og.py   (vite build + scripts/prerender.ts 뒤에, 프로젝트 루트에서)
"""
import json
import os
import re
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.getcwd()
SNAP = os.path.join(ROOT, "src", "data", "snapshot.json")
OUT = os.path.join(ROOT, "dist", "og")
SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.ttf"
SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"

PAPER = (246, 242, 234)
INK = (27, 27, 24)
MUTED = (107, 103, 94)
ACCENT = (194, 65, 43)
LINE = (217, 210, 195)
TRACK = (231, 224, 209)

W, H = 1200, 630

_fonts = {}


def font(path, size):
    key = (path, size)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(path, size)
    return _fonts[key]


def wrap(draw, text, f, max_w, max_lines=2):
    """글자 단위로 줄바꿈(한글). 쉼표 같은 문장부호는 줄 첫 자리에 오지 않게 앞 줄에 붙인다."""
    lines, cur = [], ""
    for ch in text:
        if cur and draw.textlength(cur + ch, font=f) > max_w and ch not in ",.·)·…":
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        last = lines[-1]
        while last and draw.textlength(last + "…", font=f) > max_w:
            last = last[:-1]
        lines[-1] = last + "…"
    return lines


def base(s):
    return re.sub(r"\s*[(（][^()（）]*[)）]\s*$", "", s).strip()


def draw_card(title, sub, foot, out_path):
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # 도장 + 이름
    d.rounded_rectangle((80, 70, 80 + 62, 70 + 62), radius=5, outline=ACCENT, width=4)
    f_seal = font(SERIF, 38)
    sw = d.textlength("1", font=f_seal)
    d.text((80 + 31 - sw / 2, 70 + 4), "1", font=f_seal, fill=ACCENT)
    d.text((160, 74), "1위의 이름", font=font(SERIF, 34), fill=INK)

    f_src = font(SANS, 23)
    src = "출처: GenRank.com"
    d.text((W - 80 - d.textlength(src, font=f_src), 86), src, font=f_src, fill=MUTED)

    # 머리 규칙(이중선)
    d.line((80, 158, W - 80, 158), fill=INK, width=2)
    d.line((80, 165, W - 80, 165), fill=INK, width=1)

    # 제목
    f_title = font(SERIF, 56)
    lines = wrap(d, title, f_title, W - 160, max_lines=3)
    y = 206
    for ln in lines:
        d.text((80, y), ln, font=f_title, fill=INK)
        y += 76

    # 부제
    if sub:
        f_sub = font(SANS, 29)
        sy = max(y + 10, 420)
        for ln in wrap(d, sub, f_sub, W - 160, max_lines=2):
            d.text((80, sy), ln, font=f_sub, fill=MUTED)
            sy += 40

    # 바닥 규칙 + 출처 줄
    d.line((80, 522, W - 80, 522), fill=LINE, width=2)
    f_foot = font(SANS, 23)
    d.text((80, 540), foot, font=f_foot, fill=MUTED)
    site = "genrank-first-name.pages.dev"
    d.text((W - 80 - d.textlength(site, font=f_foot), 540), site, font=f_foot, fill=INK)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    # 64색 팔레트로 줄여 한 장 40~70KB → 15~25KB (1,184장 배포 크기 절약)
    img.quantize(colors=64, method=Image.Quantize.MEDIANCUT).save(out_path, "PNG", optimize=True)


def days_ko(week):
    import datetime

    y, m, dd = map(int, week.split("-"))
    return ["월", "화", "수", "목", "금", "토", "일"][datetime.date(y, m, dd).weekday()]


def main():
    snap = json.load(open(SNAP, encoding="utf-8"))
    meta = snap["meta"]
    week = meta["week_start"]
    week_label = f"{week}({days_ko(week)})"
    method = meta["methodology_version"]
    foot = f"측정 주 {week_label} 시작 · 한국어판 · 방법론 {method}"

    cats = snap["categories"]
    n = len(cats)
    top1 = [c["leaders"][0]["name"] for c in cats]

    # 1) 홈
    draw_card(
        f"AI가 1위라고 부른 {n}개 업종 이름 사이에, 내 이름을 넣어 보세요",
        "간판·명함을 발주하기 전날 밤, 3분이면 겹침·닮음·길이를 확인합니다.",
        foot,
        os.path.join(OUT, "home.png"),
    )

    # 2) 통계
    draw_card(
        f"1위 이름 {n}개의 생김새",
        "4글자 99개(15.6%) · 끝 글자 '스' 38개 · 숨고는 8개 업종에서 1위",
        foot,
        os.path.join(OUT, "stats.png"),
    )

    # 3) 업종 페이지
    for c in cats:
        names = [l["name"] for l in c["leaders"][:3]]
        sub = " · ".join(f"{i + 1}위 {nm}" for i, nm in enumerate(names))
        draw_card(f"{c['name_ko']} 1~3위 이름", sub, foot, os.path.join(OUT, "c", f"{c['key']}.png"))

    # 4) 이름 페이지 (1위 slug 547개)
    brand = {}
    for c in cats:
        l = c["leaders"][0]
        g = brand.setdefault(l["slug"], {"name": l["name"], "cats": []})
        g["cats"].append(c["name_ko"])
    for slug, g in brand.items():
        cat_txt = " · ".join(g["cats"][:3]) + (" 외" if len(g["cats"]) > 3 else "")
        draw_card(
            f"{g['name']} — 어느 업종에서 1위인가",
            f"{len(g['cats'])}개 업종 1위 — {cat_txt}",
            foot,
            os.path.join(OUT, "b", f"{slug}.png"),
        )

    total = 2 + len(cats) + len(brand)
    size = 0
    for dp, _, fs in os.walk(OUT):
        for f in fs:
            size += os.path.getsize(os.path.join(dp, f))
    print(f"og:image {total}장 (홈 1 · 통계 1 · 업종 {len(cats)} · 이름 {len(brand)}) · {size / 1024 / 1024:.1f}MB → dist/og/")


if __name__ == "__main__":
    sys.exit(main())
