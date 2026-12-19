#!/usr/bin/env python3
"""Render the Arabinda07 GitHub profile visual assets (stdlib + ImageMagick CLI).

Generates:
  - assets/hero-light.jpg / hero-dark.jpg (composited from hero-base-*.jpg)
  - assets/stack-light.svg / stack-dark.svg (official Simple Icons marks)
  - assets/botanical-light.svg / botanical-dark.svg (living ivy vine from real commits)
  - assets/work-reflections-light.svg / -dark.svg + favorite repo cards (Selected Work)
"""

from __future__ import annotations

import argparse
import html
import json
import math
import os
import re
import shutil
import subprocess
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
README_PATH = ROOT / "README.md"
USER_AGENT = "arabinda07-profile-renderer/3.0"

INTRO_LINES = [
    "Hi, I'm Arabinda,",
    "welcome to my",
    "github profile!",
]

# Favorite-first order (user supplied ascending order of liking)
SELECTED_REPOS = [
    ("cricket-rivalries", "franchise cricket is the doom of cricket"),
    ("Fantasy-Premier-League", "FPL squad predictor"),
    ("client_project", "jewellery shop setup"),
    ("Share-N-Grow", "art group"),
]

REFLECTIONS_URL = "https://play.google.com/store/apps/details?id=com.arabinda.reflections"

# Official Simple Icons 24x24 SVG paths (monochrome, tinted cleanly to match theme palette)
SIMPLE_ICON_PATHS: dict[str, str] = {
    "TypeScript": (
        "M1.125 0C.502 0 0 .502 0 1.125v21.75C0 23.498.502 24 1.125 24h21.75c.623 0 "
        "1.125-.502 1.125-1.125V1.125C24 .502 23.498 0 22.875 0zm17.363 9.75c.612 0 1.154.037 "
        "1.627.111a6.38 6.38 0 0 1 1.306.34v2.458a3.95 3.95 0 0 0-.643-.361 5.093 5.093 0 0 "
        "0-.717-.26 5.453 5.453 0 0 0-1.426-.2c-.3 0-.573.028-.819.086a2.1 2.1 0 0 "
        "0-.623.242c-.17.104-.3.229-.393.374a.888.888 0 0 0-.14.49c0 .196.053.373.156.529.104.156.252.304.443.444s.423.276.696.41c.273.135.582.274.926.416.47.197.892.407 "
        "1.266.628.374.222.695.473.963.753.268.279.472.598.614.957.142.359.214.776.214 1.253 "
        "0 .657-.125 1.21-.373 1.656a3.033 3.033 0 0 1-1.012 1.085 4.38 4.38 0 0 1-1.487.596c-.566.12-1.163.18-1.79.18a9.916 "
        "9.916 0 0 1-1.84-.164 5.544 5.544 0 0 1-1.512-.493v-2.63a5.033 5.033 0 0 0 3.237 1.2c.333 0 .624-.03.872-.09.249-.06.456-.144.623-.25.166-.108.29-.234.373-.38a1.023 "
        "1.023 0 0 0-.074-1.089 2.12 2.12 0 0 0-.537-.5 5.597 5.597 0 0 0-.807-.444 27.72 27.72 0 0 0-1.007-.436c-.918-.383-1.602-.852-2.053-1.405-.45-.553-.676-1.222-.676-2.005 "
        "0-.614.123-1.141.369-1.582.246-.441.58-.804 1.004-1.089a4.494 4.494 0 0 1 1.47-.629 "
        "7.536 7.536 0 0 1 1.77-.201zm-15.113.188h9.563v2.166H9.506v9.646H6.789v-9.646H3.375z"
    ),
    "JavaScript": (
        "M0 0h24v24H0V0zm22.034 18.276c-.175-1.095-.888-2.015-3.003-2.873-.736-.345-1.554-.585-1.797-1.14-.091-.33-.105-.51-.046-.705.15-.646.915-.84 "
        "1.515-.66.39.12.75.42.976.9 1.034-.676 1.034-.676 1.755-1.125-.27-.42-.404-.601-.586-.78-.63-.705-1.469-1.065-2.834-1.034l-.705.089c-.676.165-1.32.525-1.71 "
        "1.005-1.14 1.291-.811 3.541.569 4.471 1.365 1.02 3.361 1.244 3.616 2.205.24 1.17-.87 1.545-1.966 1.41-.811-.18-1.26-.586-1.755-1.336l-1.83 1.051c.21.48.45.689.81 "
        "1.109 1.74 1.756 6.09 1.666 6.871-1.004.029-.09.24-.705.074-1.65l.046.067zm-8.983-7.245h-2.248c0 1.938-.009 3.864-.009 5.805 0 1.232.063 2.363-.138 2.711-.33.689-1.18.601-1.566.48-.396-.196-.597-.466-.83-.855-.063-.105-.11-.196-.127-.196l-1.825 "
        "1.125c.305.63.75 1.172 1.324 1.517.855.51 2.004.675 3.207.405.783-.226 1.458-.691 1.811-1.411.51-.93.402-2.07.397-3.346.012-2.054 0-4.109 0-6.179l.004-.056z"
    ),
    "Python": (
        "M14.25.18l.9.2.73.26.59.3.45.32.34.34.25.33.17.32.11.3.06.26.03.22v.17l-.02.13v.08L18 4.4v.07l-.02.13-.04.19-.06.25-.09.3-.12.33-.15.36-.18.39-.22.41-.26.43-.3.43-.35.43-.39.42-.44.4-.49.37-.53.34-.58.29-.62.24-.66.18-.7.11-.73.03H9.33l-.05.01H9.1l-.06.01-.07.01-.08.02-.09.02-.1.03-.1.04-.11.05-.11.06-.11.08-.11.09-.1.1-.1.12-.09.14-.08.15-.07.17-.05.19-.04.2-.02.23v.25l-.02.07-.03.22-.06.27-.09.31-.12.34-.15.37-.18.39-.22.41-.26.42-.3.42-.34.4-.38.38-.42.34-.47.3-.51.25-.56.19-.6.13-.65.06-.69-.02H4.58l-.68-.05-.65-.1-.61-.15-.57-.2-.52-.24-.47-.29-.42-.33-.37-.37-.32-.4-.27-.43-.22-.45-.17-.47-.12-.48-.08-.48-.04-.47-.01-.45V9.1l.04-.5.08-.49.13-.48.18-.47.23-.44.28-.42.33-.38.38-.35.43-.3.48-.26.53-.2.58-.14.63-.08.67-.01h.07l.07-.01h.21l.07-.01h.22l.08-.01h.24l.08-.01h.25l.08-.01h.25l.09-.01h3.55l.09-.01h.09l.08-.01.08-.02.08-.02.07-.03.07-.04.06-.05.06-.05.05-.06.05-.07.04-.08.03-.08.02-.09.02-.1.01-.1V2.98h-4.6V2.3h4.6l-.01-.09-.02-.09-.03-.09-.04-.09-.05-.09-.06-.09-.07-.09-.09-.09-.1-.09-.11-.08-.12-.08-.14-.07-.15-.06-.16-.05-.18-.04-.19-.03-.21-.02-.22-.01H9.75l-.68.02-.65.06-.61.11-.57.16-.53.21-.48.26-.44.3-.39.35-.35.38-.3.41-.25.43-.2.45-.15.46-.1.46-.06.46-.02.44v.04H7.1v-.05l.01-.11.03-.13.05-.15.07-.16.09-.16.12-.17.14-.17.17-.16.19-.15.21-.14.24-.12.26-.1.28-.08.3-.06.32-.03.34-.01h.05l.06-.01h4.14zM9.2 1.85a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zm5.37 19.37a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8z"
    ),
    "HTML": (
        "M1.5 0h21l-1.91 21.563L11.977 24l-8.564-2.438L1.5 0zm7.031 9.75l-.232-2.718 "
        "10.059.003.23-2.622L5.412 4.41l.698 8.01h9.126l-.326 3.426-2.91.804-2.955-.81-.188-2.11H6.248l.33 "
        "4.171L12 19.351l5.379-1.443.744-8.157H8.531z"
    ),
    "CSS": (
        "M1.5 0h21l-1.91 21.563L11.977 24l-8.565-2.438L1.5 0zm17.09 4.413L5.41 4.41l.213 "
        "2.622 10.125.002-.255 2.716h-6.64l.24 2.573h6.182l-.366 3.523-2.91.804-2.956-.81-.188-2.11h-2.61l.29 "
        "3.855L12 19.288l5.373-1.53L18.59 4.414z"
    ),
    "Kotlin": "M24 24H0V0h24L12 12Z",
    "Go": (
        "M1.811 10.231c-.047 0-.058-.023-.035-.059l.246-.315c.023-.035.081-.058.128-.058h4.172c.046 0 .058.035.035.07l-.199.303c-.023.036-.082.07-.117.07zM.047 "
        "11.306c-.047 0-.059-.023-.035-.058l.245-.316c.023-.035.082-.058.129-.058h5.328c.047 0 .07.035.058.07l-.093.28c-.012.047-.058.07-.105.07zm2.828 "
        "1.075c-.047 0-.059-.035-.035-.07l.163-.292c.023-.035.07-.07.117-.07h2.337c.047 0 .07.035.07.082l-.023.28c0 .047-.047.082-.082.082zm12.129-2.36c-.736.187-1.239.327-1.963.514-.176.046-.187.058-.34-.117-.174-.199-.303-.327-.548-.444-.737-.362-1.45-.257-2.115.175-.795.514-1.204 "
        "1.274-1.192 2.22.011.935.654 1.706 1.577 1.835.795.105 1.46-.175 1.987-.77.105-.13.198-.27.315-.433H10.47c-.245 0-.304-.152-.222-.35.152-.363.432-.97.596-1.274a.315.315 "
        "0 0 1 .292-.187h4.253c-.023.316-.023.631-.07.947a4.983 4.983 0 0 1-.958 2.29c-.841 1.11-1.94 1.8-3.33 1.986-1.145.152-2.209-.07-3.143-.77-.865-.655-1.356-1.52-1.484-2.595-.152-1.274.222-2.419 "
        ".993-3.424.83-1.086 1.928-1.776 3.272-2.02 1.098-.2 2.15-.07 3.096.571.62.41 1.063.97 1.356 1.648.07.105.023.164-.117.2m3.868 "
        "6.461c-1.064-.024-2.034-.328-2.852-1.029a3.665 3.665 0 0 1-1.262-2.255c-.21-1.32.152-2.489.947-3.529.853-1.122 1.881-1.706 3.272-1.951 1.192-.21 2.314-.094 3.33.596.923.63 "
        "1.496 1.484 1.648 2.605.198 1.578-.257 2.863-1.344 3.962-.771.783-1.718 1.273-2.805 1.495-.315.06-.63.07-.934.106zm2.78-4.721c-.011-.152-.011-.27-.034-.386-.21-1.157-1.274-1.811-2.384-1.554-1.087.245-1.788.935-2.045 "
        "2.033-.21.912.234 1.835 1.075 2.209.643.28 1.285.245 1.905-.07.923-.48 1.425-1.227 1.484-2.232z"
    ),
}

# Clean standard brand palette (used only subtly on tiny indicator or keep clean monochrome)
LANG_COLORS = {
    "TypeScript": "#3178C6",
    "JavaScript": "#D4AE1E",
    "Python": "#3776AB",
    "HTML": "#E34F26",
    "CSS": "#1572B6",
    "Kotlin": "#7F52FF",
    "Go": "#00ADD8",
}

# Cleaner crisp Python mark (two interlocking snakes) that scales crisply at 18px
PYTHON_CLEAN_SVG = (
    '<path d="M11.914 0C5.82 0 6.2 2.656 6.2 2.656l.007 2.752h5.814v.826H3.9S0 5.789 0 11.969'
    'c0 6.18 3.403 5.96 3.403 5.96h2.03v-2.867s-.109-3.42 3.35-3.42h5.766s3.24.052 3.24-3.148V3.202'
    'S18.28 0 11.914 0zM8.708 1.85a1.04 1.04 0 1 1 0 2.08 1.04 1.04 0 0 1 0-2.08z"/>'
    '<path d="M12.086 24c6.094 0 5.714-2.656 5.714-2.656l-.007-2.752h-5.814v-.826h8.12S24 18.211 24 12.031'
    'c0-6.18-3.403-5.96-3.403-5.96h-2.03v2.867s.109 3.42-3.35 3.42H9.45s-3.24-.052-3.24 3.148v5.292'
    'S5.72 24 12.086 24zm3.206-1.85a1.04 1.04 0 1 1 0-2.08 1.04 1.04 0 0 1 0 2.08z"/>'
)

PLAY_ICON_INNER = (
    '<path fill="#4285F4" d="M3.609 1.814L13.792 12 3.61 22.186a2.366 2.366 0 0 1-.61-1.608V3.422c0-.617.232-1.179.609-1.608z"/>'
    '<path fill="#34A853" d="M17.243 8.549L13.792 12l3.451 3.451 3.896-2.226c.926-.529.926-1.921 0-2.45l-3.896-2.226z"/>'
    '<path fill="#FBBC05" d="M3.609 22.186L13.792 12l3.451 3.451-11.236 6.418c-.838.479-1.787.589-2.398.317z"/>'
    '<path fill="#EA4335" d="M17.243 8.549L6.007 2.131c-.611-.272-1.56-.162-2.398.317L13.792 12l3.451-3.451z"/>'
)


def fetch_json(url: str, headers: dict[str, str] | None = None, timeout: int = 8) -> dict | list | None:
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def fetch_text(url: str, timeout: int = 10) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return ""
            return resp.read().decode("utf-8", errors="ignore")
    except (urllib.error.URLError, TimeoutError, OSError):
        return ""


def fetch_arsenal_scoreline() -> str:
    espn = fetch_json("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/359/schedule")
    if isinstance(espn, dict):
        events = espn.get("events", [])
        completed = [
            ev
            for ev in events
            if ev.get("competitions")
            and ev["competitions"][0].get("status", {}).get("type", {}).get("completed")
        ]
        if completed:
            latest = completed[-1]
            competitors = latest["competitions"][0].get("competitors", [])
            arsenal = next((c for c in competitors if str(c.get("team", {}).get("id")) == "359"), None)
            opponent = next((c for c in competitors if str(c.get("team", {}).get("id")) != "359"), None)
            if arsenal and opponent:
                def parse_score(entry: dict) -> int:
                    sc = entry.get("score", 0)
                    if isinstance(sc, dict):
                        return int(round(float(sc.get("value", sc.get("displayValue", 0)))))
                    return int(round(float(sc)))

                try:
                    a_goals = parse_score(arsenal)
                    o_goals = parse_score(opponent)
                    opp_name = str(opponent.get("team", {}).get("shortDisplayName") or "Opponent")
                    return f"Arsenal {a_goals}\u2013{o_goals} {opp_name}"
                except (ValueError, TypeError):
                    pass

    tsdb = fetch_json("https://www.thesportsdb.com/api/v1/json/3/eventslast.php?id=133604")
    if isinstance(tsdb, dict) and isinstance(tsdb.get("results"), list) and tsdb["results"]:
        match = tsdb["results"][0]
        home = str(match.get("strHomeTeam", ""))
        away = str(match.get("strAwayTeam", ""))
        hs = match.get("intHomeScore")
        as_ = match.get("intAwayScore")
        if hs is not None and as_ is not None:
            try:
                h_i, a_i = int(hs), int(as_)
                is_home = "arsenal" in home.lower()
                a_goals, o_goals = (h_i, a_i) if is_home else (a_i, h_i)
                opp = away if is_home else home
                return f"Arsenal {a_goals}\u2013{o_goals} {opp}"
            except (ValueError, TypeError):
                pass

    return ""


def fetch_repo_stack(user: str, max_items: int = 6) -> list[tuple[str, int]]:
    token = os.getenv("GITHUB_TOKEN", "").strip()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    repos = fetch_json(
        f"https://api.github.com/users/{user}/repos?per_page=100&type=owner",
        headers=headers,
    )
    if not isinstance(repos, list) or not repos:
        return []

    counts: dict[str, int] = {}
    for repo in repos:
        if repo.get("fork") or repo.get("private"):
            continue
        lang = repo.get("language")
        if isinstance(lang, str) and lang.strip():
            counts[lang] = counts.get(lang, 0) + 1

    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0].lower()))[:max_items]


def fetch_selected_repos(user: str) -> list[dict[str, str]]:
    token = os.getenv("GITHUB_TOKEN", "").strip()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    items: list[dict[str, str]] = []
    for name, fallback_desc in SELECTED_REPOS:
        data = fetch_json(f"https://api.github.com/repos/{user}/{name}", headers=headers)
        if isinstance(data, dict) and data.get("name"):
            desc = str(data.get("description") or "").strip() or fallback_desc
            lang = str(data.get("language") or "").strip()
            homepage = str(data.get("homepage") or "").strip()
            domain = urlparse(homepage).netloc if homepage else ""
            url = str(data.get("html_url") or f"https://github.com/{user}/{name}")
            items.append({
                "name": name,
                "desc": desc,
                "lang": lang,
                "domain": domain,
                "url": url,
                "homepage": homepage,
            })
        else:
            items.append({
                "name": name,
                "desc": fallback_desc,
                "lang": "",
                "domain": "",
                "url": f"https://github.com/{user}/{name}",
                "homepage": "",
            })
    return items


def fetch_contributions(user: str) -> dict:
    raw = fetch_text(f"https://github.com/users/{user}/contributions")
    if not raw:
        return {"total": 0, "active_days": 0, "weeks": [], "months": []}

    # Extract each (date, level) pair from GitHub's contribution calendar HTML
    pairs = re.findall(r'data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-level="([0-4])"', raw)
    if not pairs:
        # Handle reversed attribute order
        pairs = [(d, lv) for lv, d in re.findall(r'data-level="([0-4])"[^>]*data-date="(\d{4}-\d{2}-\d{2})"', raw)]
    pairs.sort(key=lambda x: x[0])

    total_match = re.search(r"([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year", raw)
    total = int(total_match.group(1).replace(",", "")) if total_match else sum(int(lv) for _, lv in pairs)
    active_days = sum(1 for _, lv in pairs if lv != "0")

    # Bucket into ~52 chronological weeks using peak + active-day score per week
    weeks: list[dict] = []
    for i in range(0, len(pairs), 7):
        chunk = pairs[i : i + 7]
        if not chunk:
            continue
        levels = [int(lv) for _, lv in chunk]
        peak = max(levels)
        active = sum(1 for v in levels if v > 0)
        score = sum(levels)
        weeks.append({
            "date": chunk[0][0],
            "peak": peak,
            "active": active,
            "score": score,
        })

    return {"total": total, "active_days": active_days, "weeks": weeks}


def pick_font(candidates: list[str], fallback: str) -> str:
    magick_bin = shutil.which("convert") or shutil.which("magick")
    if not magick_bin:
        return fallback
    try:
        res = subprocess.run(
            [magick_bin, "-list", "font"],
            capture_output=True,
            text=True,
            timeout=6,
            check=False,
        )
        available = set(re.findall(r"Font:\s*(\S+)", res.stdout))
        for cand in candidates:
            if cand in available:
                return cand
    except (OSError, subprocess.SubprocessError):
        pass
    return fallback


def composite_hero_jpg(mode: str, base_path: Path, out_path: Path, scoreline: str) -> None:
    magick_bin = shutil.which("convert") or shutil.which("magick")
    if not magick_bin:
        shutil.copyfile(base_path, out_path)
        return

    serif_font = pick_font(
        ["Liberation-Serif-Bold", "DejaVu-Serif-Bold", "Liberation-Serif"],
        "DejaVu-Serif-Bold",
    )
    mono_font = pick_font(
        ["JetBrains-Mono-Medium", "JetBrains-Mono-Regular", "Liberation-Mono", "DejaVu-Sans-Mono"],
        "DejaVu-Sans-Mono",
    )

    if mode == "dark":
        scrim_fill = "rgba(15,20,14,0.48)"
        intro_color = "#F3F1E8"
        rule_color = "#8FB87B"
        score_color = "#C2E2B9"
        shadow_color = "rgba(8,12,8,0.55)"
    else:
        scrim_fill = "rgba(248,245,234,0.58)"
        intro_color = "#1B2418"
        rule_color = "#226E00"
        score_color = "#226E00"
        shadow_color = "rgba(255,255,255,0.35)"

    tx = 118
    start_y = 352
    line_step = 58
    rule_y = start_y + (len(INTRO_LINES) - 1) * line_step + 34
    score_y = rule_y + 44

    cmd: list[str] = [
        magick_bin,
        str(base_path),
        "(",
        "-size",
        "1600x900",
        "xc:none",
        "-fill",
        scrim_fill,
        "-draw",
        "roundrectangle 72,265 606,608 18,18",
        "-blur",
        "0x26",
        ")",
        "-composite",
    ]

    for i, line in enumerate(INTRO_LINES):
        yy = start_y + i * line_step
        cmd += [
            "-font", serif_font, "-pointsize", "46",
            "-fill", shadow_color, "-annotate", f"+{tx}+{yy + 2}", line,
            "-fill", intro_color, "-annotate", f"+{tx}+{yy}", line,
        ]

    cmd += ["-fill", rule_color, "-draw", f"rectangle {tx},{rule_y} {tx + 82},{rule_y + 3}"]

    if scoreline:
        cmd += [
            "-font", mono_font, "-pointsize", "23",
            "-fill", shadow_color, "-annotate", f"+{tx}+{score_y + 1}", scoreline,
            "-fill", score_color, "-annotate", f"+{tx}+{score_y}", scoreline,
        ]

    cmd += ["-strip", "-quality", "88", str(out_path)]
    subprocess.run(cmd, check=True)


def esc(value: str) -> str:
    return html.escape(str(value), quote=True)


def lang_icon_svg(lang: str, x: float, y: float, size: float, fill: str) -> str:
    if lang == "Python":
        inner = PYTHON_CLEAN_SVG
    elif lang in SIMPLE_ICON_PATHS:
        inner = f'<path d="{SIMPLE_ICON_PATHS[lang]}"/>'
    else:
        return (
            f'<circle cx="{x + size / 2:.1f}" cy="{y + size / 2:.1f}" r="{size * 0.36:.1f}" '
            f'fill="{fill}" opacity="0.85"/>'
        )
    scale = size / 24.0
    return f'<g transform="translate({x:.1f}, {y:.1f}) scale({scale:.4f})" fill="{fill}">{inner}</g>'


def render_stack_svg(mode: str, stack: list[tuple[str, int]]) -> str:
    if mode == "dark":
        bg, border, ink, muted = "#0F130E", "#2A3626", "#ECEBE4", "#8B9985"
        tile_bg, tile_border, default_icon = "#151C14", "#293525", "#8FB87B"
    else:
        bg, border, ink, muted = "#F9FDF7", "#C5D4BF", "#1B2418", "#4F6648"
        tile_bg, tile_border, default_icon = "#F2F7EF", "#D0DEC9", "#226E00"

    width, height = 820, 74
    n = len(stack)
    gap, pad_x = 12, 22
    slot_w = (width - pad_x * 2 - gap * (n - 1)) / max(n, 1)
    tiles: list[str] = []

    for idx, (lang, count) in enumerate(stack):
        x = pad_x + idx * (slot_w + gap)
        # Use muted authentic icon tint harmonized with theme
        icon_color = LANG_COLORS.get(lang, default_icon) if mode == "light" else "#B8CEAF" if lang not in ("TypeScript", "Python", "HTML", "JavaScript") else LANG_COLORS.get(lang, default_icon)
        # Slightly soften bright yellow on light background for crisp contrast
        if mode == "light" and lang == "JavaScript":
            icon_color = "#C9A10C"
        repo_label = f"{count} repo" if count == 1 else f"{count} repos"
        tiles.append(
            f'<g transform="translate({x:.1f}, 15)">'
            f'<rect width="{slot_w:.1f}" height="44" rx="4" fill="{tile_bg}" stroke="{tile_border}" stroke-width="1"/>'
            f'{lang_icon_svg(lang, 14, 12, 20, icon_color)}'
            f'<text x="45" y="21" font-family="Georgia, \'Times New Roman\', serif" font-size="13.5" font-weight="700" fill="{ink}">{esc(lang)}</text>'
            f'<text x="45" y="35" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" fill="{muted}">{esc(repo_label)}</text>'
            f'</g>'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-label="Tech stack detected from public repositories">\n'
        f'  <rect x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="5" fill="{bg}" stroke="{border}" stroke-width="1"/>\n'
        f'  {"".join(tiles)}\n'
        f'</svg>\n'
    )


def render_reflections_card_svg(mode: str) -> str:
    if mode == "dark":
        bg, border, ink, accent, muted = "#131912", "#2C3A28", "#F2F0E8", "#8FB87B", "#95A48F"
    else:
        bg, border, ink, accent, muted = "#F9FDF7", "#C2D3BB", "#1B2418", "#226E00", "#4F6648"

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="820" height="84" viewBox="0 0 820 84" role="img" aria-label="Reflections on Google Play">\n'
        f'  <rect x="0.5" y="0.5" width="819" height="83" rx="5" fill="{bg}" stroke="{border}" stroke-width="1"/>'
        f'  <g transform="translate(26, 26) scale(1.3)">{PLAY_ICON_INNER}</g>'
        f'  <text x="72" y="38" font-family="Georgia, \'Times New Roman\', serif" font-size="18.5" font-weight="700" fill="{ink}">Reflections</text>'
        f'  <text x="72" y="57" font-family="Georgia, \'Times New Roman\', serif" font-size="13" fill="{muted}">My Android journaling app on Google Play</text>'
        f'  <text x="794" y="47" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" fill="{accent}">Google Play →</text>'
        f'</svg>\n'
    )


def render_repo_card_svg(mode: str, repo: dict[str, str]) -> str:
    if mode == "dark":
        bg, border, ink, accent, muted = "#0F130E", "#2A3626", "#ECEBE4", "#8FB87B", "#8B9985"
    else:
        bg, border, ink, accent, muted = "#F9FDF7", "#C5D4BF", "#1B2418", "#226E00", "#4F6648"

    lang = repo["lang"]
    icon_color = LANG_COLORS.get(lang, accent)
    if mode == "light" and lang == "JavaScript":
        icon_color = "#C9A10C"

    desc = repo["desc"]
    if len(desc) > 46:
        desc = desc[:45].rstrip(" .,;:") + "…"

    meta_parts = [p for p in (lang, repo["domain"]) if p]
    meta_text = " · ".join(meta_parts)

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="402" height="92" viewBox="0 0 402 92" role="img" aria-label="{esc(repo["name"])}">\n'
        f'  <rect x="0.5" y="0.5" width="401" height="91" rx="5" fill="{bg}" stroke="{border}" stroke-width="1"/>'
        f'  <text x="20" y="30" font-family="Georgia, \'Times New Roman\', serif" font-size="15.5" font-weight="700" fill="{ink}">{esc(repo["name"])}</text>'
        f'  <text x="382" y="30" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12" fill="{accent}">↗</text>'
        f'  <text x="20" y="51" font-family="Georgia, \'Times New Roman\', serif" font-size="12.5" fill="{muted}">{esc(desc)}</text>'
        f'  {lang_icon_svg(lang, 20, 62, 13, icon_color)}'
        f'  <text x="40" y="72.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="{muted}">{esc(meta_text)}</text>'
        f'</svg>\n'
    )


def ivy_leaf_svg(cx: float, cy: float, angle_deg: float, scale: float, fill: str, stroke: str, sway_cls: str = "") -> str:
    # Classic 3-lobed English ivy leaf silhouette echoing the hero illustration's leaves
    d = (
        "M0,0 C-1.8,-2.8 -7.8,-4.2 -9.5,-8.5 C-5.5,-9.2 -3.8,-10.5 -3.6,-13.5 "
        "C-1.4,-16 0,-18.8 0,-20 C0,-18.8 1.4,-16 3.6,-13.5 C3.8,-10.5 5.5,-9.2 "
        "9.5,-8.5 C7.8,-4.2 1.8,-2.8 0,0 Z"
    )
    vein = "M0,-1 L0,-15 M0,-6 L-5.2,-8.6 M0,-6 L5.2,-8.6"
    cls_attr = f' class="{sway_cls}"' if sway_cls else ""
    return (
        f'<g{cls_attr} transform="translate({cx:.1f},{cy:.1f}) rotate({angle_deg:.1f}) scale({scale:.2f})">'
        f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="0.9" stroke-linejoin="round"/>'
        f'<path d="{vein}" fill="none" stroke="{stroke}" stroke-width="0.55" opacity="0.55" stroke-linecap="round"/>'
        f'</g>'
    )


def render_botanical_svg(mode: str, contrib: dict) -> str:
    """Render a deterministic botanical ivy vine grown from real 52-week GitHub commits."""
    if mode == "dark":
        bg, border, ink, muted = "#0F130E", "#2A3626", "#ECEBE4", "#8B9985"
        stem = "#4F6C46"
        leaf_shades = ["#2E4629", "#3F6336", "#5D8A4D", "#8FB87B"]
        leaf_stroke = "#182416"
        berry = "#D85A47"
        rule = "#222D1F"
        node_idle = "#2C3828"
    else:
        bg, border, ink, muted = "#F9FDF7", "#C5D4BF", "#1B2418", "#4F6648"
        stem = "#486C3A"
        leaf_shades = ["#C7DEC0", "#8DBB7C", "#4E8E36", "#226E00"]
        leaf_stroke = "#1F3B17"
        berry = "#C44533"
        rule = "#DCE6D7"
        node_idle = "#CBD9C5"

    weeks = contrib.get("weeks", [])
    total = int(contrib.get("total", 0))
    active_days = int(contrib.get("active_days", 0))

    width, height = 820, 178
    x_start, x_end = 228.0, 788.0
    n_weeks = max(len(weeks), 1)

    # Organic gently undulating horizontal vine path
    pts: list[tuple[float, float]] = []
    for i in range(n_weeks):
        t = i / max(n_weeks - 1, 1)
        x = x_start + t * (x_end - x_start)
        y = 92.0 + math.sin(t * math.pi * 2.4 - 0.5) * 14.0 + math.cos(t * math.pi * 5.2) * 3.5
        pts.append((x, y))

    # Build smooth SVG path string for the main vine stem
    if len(pts) > 1:
        path_parts = [f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"]
        for i in range(1, len(pts)):
            px, py = pts[i - 1]
            cx, cy = pts[i]
            mx = (px + cx) / 2.0
            my = (py + cy) / 2.0
            path_parts.append(f"Q{px:.1f},{py:.1f} {mx:.1f},{my:.1f}")
        path_parts.append(f"L{pts[-1][0]:.1f},{pts[-1][1]:.1f}")
        stem_d = " ".join(path_parts)
    else:
        stem_d = f"M{x_start:.1f},92 L{x_end:.1f},92"

    leaves: list[str] = []
    buds: list[str] = []
    month_labels: list[str] = []
    seen_months: set[str] = set()
    last_label_x = -999.0

    for i, wk in enumerate(weeks):
        x, y = pts[i]
        peak = int(wk["peak"])
        active = int(wk["active"])

        # Label every distinct month across the full 52-week span with safe horizontal spacing
        date_str = str(wk.get("date", ""))
        if len(date_str) == 10:
            try:
                dt = datetime.strptime(date_str, "%Y-%m-%d")
                mk = dt.strftime("%Y-%m")
                if mk not in seen_months and (x - last_label_x) >= 38.0:
                    seen_months.add(mk)
                    last_label_x = x
                    month_labels.append(
                        f'<text x="{x:.1f}" y="156" text-anchor="middle" '
                        f'font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" '
                        f'font-size="9.5" fill="{muted}">{dt.strftime("%b")}</text>'
                    )
            except ValueError:
                pass

        if peak == 0:
            # Tiny dormant bud tucked just beside the stem so the vine stays continuous
            buds.append(f'<circle cx="{x:.1f}" cy="{y + (4.5 if i % 2 == 0 else -4.5):.1f}" r="1.4" fill="{node_idle}"/>')
            continue

        # Alternating top/bottom organic leaf angles deterministic to week index
        side = -1 if i % 2 == 0 else 1
        shade = leaf_shades[min(peak - 1, 3)]
        base_angle = (-28 + (i * 19) % 34) if side == -1 else (152 + (i * 17) % 34)
        base_scale = 0.72 + peak * 0.19 + (active * 0.03)
        sway = "sway-a" if (i % 7 == 0 and peak >= 2) else ("sway-b" if (i % 9 == 0 and peak >= 2) else "")
        leaves.append(ivy_leaf_svg(x, y, base_angle, base_scale, shade, leaf_stroke, sway))

        # Additional opposite smaller sprout leaf for active weeks (3+ days or high intensity)
        if peak >= 2 or active >= 4:
            opp_angle = (160 + (i * 13) % 28) if side == -1 else (-22 + (i * 11) % 28)
            opp_shade = leaf_shades[max(0, min(peak - 2, 3))]
            leaves.append(ivy_leaf_svg(x, y, opp_angle, base_scale * 0.68, opp_shade, leaf_stroke))

        # Tiny botanical berry/bud echoing the red lamp & jacket for peak weeks (level 4)
        if peak >= 4:
            bx = x + (4 if side == -1 else -4)
            by = y + (-8 if side == 1 else 8)
            leaves.append(
                f'<g><circle cx="{bx:.1f}" cy="{by:.1f}" r="3.2" fill="{berry}" stroke="{leaf_stroke}" stroke-width="0.6"/>'
                f'<circle cx="{bx - 0.9:.1f}" cy="{by - 0.9:.1f}" r="0.8" fill="#F9EFEA" opacity="0.75"/></g>'
            )

    # Quiet stem root knot on the left and delicate sprouting tendril on the right
    root_dot = f'<circle cx="{x_start - 3:.1f}" cy="{pts[0][1]:.1f}" r="3.2" fill="{stem}"/>'
    ex, ey = pts[-1]
    tip_tendril = (
        f'<path d="M{ex:.1f},{ey:.1f} Q{ex + 10:.1f},{ey - 6:.1f} {ex + 14:.1f},{ey - 2:.1f}" '
        f'fill="none" stroke="{stem}" stroke-width="1.3" stroke-linecap="round" opacity="0.85"/>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-label="Botanical ivy vine grown from {total:,} GitHub contributions in the last year">
  <style>
    @media (prefers-reduced-motion: no-preference) {{
      .sway-a {{ transform-box: fill-box; transform-origin: 50% 100%; animation: gentle-sway-a 5.6s ease-in-out infinite; }}
      .sway-b {{ transform-box: fill-box; transform-origin: 50% 100%; animation: gentle-sway-b 7.2s ease-in-out infinite; }}
    }}
    @keyframes gentle-sway-a {{ 0%, 100% {{ rotate: 0deg; }} 50% {{ rotate: 3.5deg; }} }}
    @keyframes gentle-sway-b {{ 0%, 100% {{ rotate: 0deg; }} 50% {{ rotate: -3deg; }} }}
  </style>
  <rect x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="5" fill="{bg}" stroke="{border}" stroke-width="1"/>
  <line x1="202" y1="26" x2="202" y2="152" stroke="{rule}" stroke-width="1"/>

  <text x="28" y="48" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.2" fill="{muted}">GROWING IVY</text>
  <text x="28" y="92" font-family="Georgia, 'Times New Roman', serif" font-size="34" font-weight="700" fill="{ink}">{total:,}</text>
  <text x="28" y="114" font-family="Georgia, 'Times New Roman', serif" font-size="12.5" fill="{muted}">contributions</text>
  <text x="28" y="140" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="{muted}">{active_days} active days</text>

  {"".join(buds)}
  <path d="{stem_d}" fill="none" stroke="{stem}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  {root_dot}
  {tip_tendril}
  {"".join(leaves)}
  {"".join(month_labels)}
</svg>
'''


def update_readme_block(marker: str, body: str) -> None:
    if not README_PATH.exists():
        return
    content = README_PATH.read_text(encoding="utf-8")
    pattern = re.compile(rf"(<!-- {marker}:START -->)([\s\S]*?)(<!-- {marker}:END -->)")
    if not pattern.search(content):
        return
    updated = pattern.sub(rf"\1{body}\3", content, count=1)
    if updated != content:
        README_PATH.write_text(updated, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Render Arabinda07 profile assets.")
    parser.add_argument("--user", default=os.getenv("GITHUB_USER", "Arabinda07"))
    parser.add_argument("--score", default=None)
    args = parser.parse_args()

    scoreline = args.score if args.score is not None else fetch_arsenal_scoreline()
    stack = fetch_repo_stack(args.user)
    selected = fetch_selected_repos(args.user)
    contrib = fetch_contributions(args.user)

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Dual-theme hero JPGs (lossless from untouched bases)
    for mode in ("light", "dark"):
        base_path = ASSETS_DIR / f"hero-base-{mode}.jpg"
        out_path = ASSETS_DIR / f"hero-{mode}.jpg"
        if base_path.exists():
            composite_hero_jpg(mode, base_path, out_path, scoreline)

    # 2. Stack SVGs with official Simple Icons
    if stack:
        for mode in ("light", "dark"):
            (ASSETS_DIR / f"stack-{mode}.svg").write_text(render_stack_svg(mode, stack), encoding="utf-8")
        update_readme_block(
            "STACK",
            '\n### Stack\n\n<div align="center">\n\n<picture>\n'
            '  <source media="(prefers-color-scheme: dark)" srcset="./assets/stack-dark.svg">\n'
            '  <source media="(prefers-color-scheme: light)" srcset="./assets/stack-light.svg">\n'
            '  <img alt="Tech stack detected from public GitHub repositories" src="./assets/stack-light.svg" width="100%">\n'
            '</picture>\n\n</div>\n\n---\n',
        )
    else:
        update_readme_block("STACK", "\n")

    # 3. Selected Work SVGs (Reflections + 4 favorites in descending preference order)
    for mode in ("light", "dark"):
        (ASSETS_DIR / f"work-reflections-{mode}.svg").write_text(render_reflections_card_svg(mode), encoding="utf-8")
        for repo in selected:
            slug = repo["name"].lower().replace("_", "-")
            (ASSETS_DIR / f"work-{slug}-{mode}.svg").write_text(render_repo_card_svg(mode, repo), encoding="utf-8")

    # 4. Botanical commit-growth ivy SVGs
    if contrib.get("weeks"):
        for mode in ("light", "dark"):
            (ASSETS_DIR / f"botanical-{mode}.svg").write_text(render_botanical_svg(mode, contrib), encoding="utf-8")
        update_readme_block(
            "BOTANICAL",
            '\n<div align="center">\n\n<picture>\n'
            '  <source media="(prefers-color-scheme: dark)" srcset="./assets/botanical-dark.svg">\n'
            '  <source media="(prefers-color-scheme: light)" srcset="./assets/botanical-light.svg">\n'
            '  <img alt="Botanical ivy vine grown from GitHub contributions" src="./assets/botanical-light.svg" width="100%">\n'
            '</picture>\n\n</div>\n\n---\n',
        )

    print(
        f"Rendered hero(score={scoreline!r}), stack={[f'{k}:{v}' for k, v in stack]}, "
        f"selected={[r['name'] for r in selected]}, contrib={contrib['total']}/{contrib['active_days']}d"
    )


if __name__ == "__main__":
    main()
