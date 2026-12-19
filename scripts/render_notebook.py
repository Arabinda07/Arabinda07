#!/usr/bin/env python3
"""Render the Arabinda07 GitHub profile hero JPGs and auto-detected Stack SVGs.

Zero external Python dependencies (stdlib + ImageMagick `convert` CLI).
- Composites the intro greeting and clean latest Arsenal scoreline directly onto
  assets/hero-light.jpg and assets/hero-dark.jpg from untouched base copies
  (assets/hero-base-light.jpg and assets/hero-base-dark.jpg).
- Detects languages from public non-fork GitHub repos and generates
  assets/stack-light.svg and assets/stack-dark.svg (and updates the optional
  <!-- STACK:START --> ... <!-- STACK:END --> block inside README.md).
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
README_PATH = ROOT / "README.md"
USER_AGENT = "arabinda07-profile-renderer/2.0"

INTRO_LINES = [
    "Hi, I'm Arabinda,",
    "welcome to my",
    "github profile!",
]

# Official language accent hues used sparingly on small square/circle marks
LANG_COLORS = {
    "TypeScript": "#3178C6",
    "JavaScript": "#E6C229",
    "Python": "#3776AB",
    "HTML": "#E34F26",
    "CSS": "#1572B6",
    "Kotlin": "#7F52FF",
    "Java": "#B07219",
    "Go": "#00ADD8",
    "Rust": "#CE422B",
    "Shell": "#4EAA25",
    "C": "#555555",
    "C++": "#F34B7D",
    "Dart": "#00B4AB",
    "Swift": "#F05138",
    "Ruby": "#CC342D",
}

LANG_ABBR = {
    "TypeScript": "TS",
    "JavaScript": "JS",
    "Python": "Py",
    "HTML": "</>",
    "CSS": "CSS",
    "Kotlin": "Kt",
    "Java": "Jv",
    "Go": "Go",
    "Rust": "Rs",
    "Shell": "$_",
    "C": "C",
    "C++": "C+",
    "Dart": "Dt",
    "Swift": "Sw",
    "Ruby": "Rb",
}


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


def fetch_arsenal_scoreline() -> str:
    """Return a clean scoreline string like 'Arsenal 3–0 Coventry', or '' if unavailable."""
    # Primary: ESPN free no-key Premier League schedule JSON (Arsenal team ID = 359)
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

    # Fallback: TheSportsDB free no-key endpoint (Arsenal team ID = 133604)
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
    """Aggregate primary languages from public non-fork repos, sorted by repo count."""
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

    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0].lower()))
    return ranked[:max_items]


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


def composite_hero_jpg(
    mode: str,
    base_path: Path,
    out_path: Path,
    scoreline: str,
) -> None:
    """Composite intro copy and clean Arsenal scoreline directly onto hero JPG."""
    magick_bin = shutil.which("convert") or shutil.which("magick")
    if not magick_bin:
        shutil.copyfile(base_path, out_path)
        print("Warning: ImageMagick not found; copied base hero without text overlay.")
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

    # Place strictly inside the calm open left wooden wall planks (x: 112..585, y: 280..600)
    # avoiding hanging top-left ivy (y < 245) and bottom-left ivy (y > 630).
    tx = 118
    start_y = 352
    line_step = 58
    rule_y = start_y + (len(INTRO_LINES) - 1) * line_step + 34
    score_y = rule_y + 44

    cmd: list[str] = [
        magick_bin,
        str(base_path),
        # Soft feathered panel scrim so wood grain breathes while text contrast stays high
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

    # Subtle shadow + crisp intro text lines
    for i, line in enumerate(INTRO_LINES):
        yy = start_y + i * line_step
        cmd += [
            "-font",
            serif_font,
            "-pointsize",
            "46",
            "-fill",
            shadow_color,
            "-annotate",
            f"+{tx}+{yy + 2}",
            line,
            "-fill",
            intro_color,
            "-annotate",
            f"+{tx}+{yy}",
            line,
        ]

    # Delicate editorial divider rule
    cmd += [
        "-fill",
        rule_color,
        "-draw",
        f"rectangle {tx},{rule_y} {tx + 82},{rule_y + 3}",
    ]

    # Clean Arsenal scoreline only
    if scoreline:
        cmd += [
            "-font",
            mono_font,
            "-pointsize",
            "23",
            "-fill",
            shadow_color,
            "-annotate",
            f"+{tx}+{score_y + 1}",
            scoreline,
            "-fill",
            score_color,
            "-annotate",
            f"+{tx}+{score_y}",
            scoreline,
        ]

    cmd += [
        "-strip",
        "-quality",
        "88",
        str(out_path),
    ]

    subprocess.run(cmd, check=True)


def esc(value: str) -> str:
    return html.escape(str(value), quote=True)


def render_stack_svg(mode: str, stack: list[tuple[str, int]]) -> str:
    """Render a minimal, editorial dual-theme horizontal Stack strip."""
    if mode == "dark":
        bg = "#0F130E"
        border = "#2A3626"
        ink = "#ECEBE4"
        muted = "#8B9985"
        badge_bg = "#171F15"
        badge_border = "#2E3B2A"
    else:
        bg = "#F9FDF7"
        border = "#C5D4BF"
        ink = "#1B2418"
        muted = "#4F6648"
        badge_bg = "#F0F6EC"
        badge_border = "#CDDACA"

    width = 820
    height = 74
    items_svg: list[str] = []
    n = len(stack)
    gap = 12
    pad_x = 22
    slot_w = (width - pad_x * 2 - gap * (n - 1)) / max(n, 1)

    for idx, (lang, count) in enumerate(stack):
        x = pad_x + idx * (slot_w + gap)
        accent = LANG_COLORS.get(lang, "#226E00" if mode == "light" else "#8FB87B")
        abbr = LANG_ABBR.get(lang, lang[:2])
        repo_label = f"{count} repo" if count == 1 else f"{count} repos"
        items_svg.append(
            f'<g transform="translate({x:.1f}, 15)">'
            f'<rect width="{slot_w:.1f}" height="44" rx="4" fill="{badge_bg}" stroke="{badge_border}" stroke-width="1"/>'
            f'<rect x="13" y="10" width="24" height="24" rx="4" fill="{accent}"/>'
            f'<text x="25" y="26" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" font-weight="700" fill="#FFFFFF">{esc(abbr)}</text>'
            f'<text x="48" y="21" font-family="Georgia, \'Times New Roman\', serif" font-size="13.5" font-weight="700" fill="{ink}">{esc(lang)}</text>'
            f'<text x="48" y="35" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" fill="{muted}">{esc(repo_label)}</text>'
            f'</g>'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-label="Tech stack detected from public repositories">\n'
        f'  <rect x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="5" fill="{bg}" stroke="{border}" stroke-width="1"/>\n'
        f'  {"".join(items_svg)}\n'
        f'</svg>\n'
    )


def update_stack_section_in_readme(has_stack: bool) -> None:
    if not README_PATH.exists():
        return
    content = README_PATH.read_text(encoding="utf-8")
    pattern = re.compile(r"(<!-- STACK:START -->)([\s\S]*?)(<!-- STACK:END -->)")
    if not pattern.search(content):
        return

    if has_stack:
        block = (
            "\n### Stack\n\n"
            "<div align=\"center\">\n\n"
            "<picture>\n"
            "  <source media=\"(prefers-color-scheme: dark)\" srcset=\"./assets/stack-dark.svg\">\n"
            "  <source media=\"(prefers-color-scheme: light)\" srcset=\"./assets/stack-light.svg\">\n"
            "  <img alt=\"Tech stack detected from public GitHub repositories\" src=\"./assets/stack-light.svg\" width=\"100%\">\n"
            "</picture>\n\n"
            "</div>\n\n---\n"
        )
    else:
        block = "\n"

    updated = pattern.sub(rf"\1{block}\3", content, count=1)
    if updated != content:
        README_PATH.write_text(updated, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Render hero JPGs and Stack SVGs for Arabinda07.")
    parser.add_argument("--user", default=os.getenv("GITHUB_USER", "Arabinda07"))
    parser.add_argument("--score", default=None, help="Override Arsenal scoreline (for local testing).")
    parser.add_argument("--skip-stack", action="store_true", help="Skip GitHub stack fetch.")
    args = parser.parse_args()

    scoreline = args.score if args.score is not None else fetch_arsenal_scoreline()
    stack = [] if args.skip_stack else fetch_repo_stack(args.user)

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    for mode in ("light", "dark"):
        base_path = ASSETS_DIR / f"hero-base-{mode}.jpg"
        out_path = ASSETS_DIR / f"hero-{mode}.jpg"
        if base_path.exists():
            composite_hero_jpg(mode, base_path, out_path, scoreline)
        else:
            print(f"Warning: Missing base image {base_path}")

    if stack:
        (ASSETS_DIR / "stack-light.svg").write_text(render_stack_svg("light", stack), encoding="utf-8")
        (ASSETS_DIR / "stack-dark.svg").write_text(render_stack_svg("dark", stack), encoding="utf-8")
        update_stack_section_in_readme(True)
    else:
        update_stack_section_in_readme(False)

    print(f"Hero rendered (score={scoreline!r}), stack={[f'{k}:{v}' for k, v in stack]}")


if __name__ == "__main__":
    main()
