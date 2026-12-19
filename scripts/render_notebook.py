#!/usr/bin/env python3
"""Render the living Lab Notebook SVGs, desk-state SVG strips, and colophon date.

Zero external dependencies (Python 3.11+ stdlib only).
Reads public GitHub commit/release activity, Arsenal's most recent Premier League
result (via ESPN's free no-key API with TheSportsDB fallback), and an optional
homelab status endpoint, then writes:
  - assets/notebook-light.svg
  - assets/notebook-dark.svg
  - assets/hero-state-light.svg
  - assets/hero-state-dark.svg
and updates the <!-- COLOPHON:START --> block inside README.md.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
README_PATH = ROOT / "README.md"

IST = ZoneInfo("Asia/Kolkata")
USER_AGENT = "arabinda07-living-notebook/1.0"

DESK_STATES = {
    "morning": {
        "label": "Morning coffee & margin notes",
        "window": "05:00–11:59 IST",
        "folio": "Edition I · Morning",
    },
    "afternoon": {
        "label": "Afternoon deep work",
        "window": "12:00–18:59 IST",
        "folio": "Edition II · Afternoon",
    },
    "night": {
        "label": "Late-night reading",
        "window": "19:00–04:59 IST",
        "folio": "Edition III · Night",
    },
}


def resolve_desk_state(now_ist: datetime, override: str | None = None) -> str:
    if override in DESK_STATES:
        return override
    hour = now_ist.hour
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 19:
        return "afternoon"
    return "night"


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


def fetch_latest_work(user: str, priority_repo: str = "reflections") -> dict[str, str]:
    token = os.getenv("GITHUB_TOKEN", "").strip()
    headers = {"Authorization": f"Bearer {token}"} if token else {}

    repos = fetch_json(
        f"https://api.github.com/users/{user}/repos?sort=pushed&per_page=12&type=owner",
        headers=headers,
    )
    if not isinstance(repos, list) or not repos:
        return {
            "repo": priority_repo.title(),
            "ref": "HEAD",
            "message": "Quietly tending notebooks between builds.",
            "meta": f"github.com/{user}",
        }

    public_repos = [r for r in repos if not r.get("private") and not r.get("fork")]
    if not public_repos:
        public_repos = [r for r in repos if not r.get("private")]

    chosen = next(
        (r for r in public_repos if priority_repo.lower() in str(r.get("name", "")).lower()),
        public_repos[0] if public_repos else repos[0],
    )
    repo_name = str(chosen.get("name", priority_repo))
    default_branch = str(chosen.get("default_branch", "main"))

    # Prefer latest release tag if newer, otherwise latest commit message
    release = fetch_json(
        f"https://api.github.com/repos/{user}/{repo_name}/releases/latest",
        headers=headers,
    )
    commits = fetch_json(
        f"https://api.github.com/repos/{user}/{repo_name}/commits?sha={default_branch}&per_page=1",
        headers=headers,
    )

    message = "Tending the working tree."
    ref = default_branch
    date_label = ""

    if isinstance(commits, list) and commits:
        commit_obj = commits[0].get("commit", {})
        raw_msg = str(commit_obj.get("message", "")).splitlines()[0].strip()
        if raw_msg:
            message = raw_msg
        raw_sha = str(commits[0].get("sha", ""))[:7]
        if raw_sha:
            ref = raw_sha
        raw_date = str(commit_obj.get("author", {}).get("date", ""))
        if raw_date:
            try:
                dt = datetime.fromisoformat(raw_date.replace("Z", "+00:00")).astimezone(IST)
                date_label = dt.strftime("%d %b")
            except ValueError:
                pass

    if isinstance(release, dict) and release.get("tag_name"):
        tag = str(release["tag_name"]).strip()
        rel_name = str(release.get("name") or "").strip()
        if not rel_name or rel_name == tag:
            rel_note = message
        else:
            rel_note = rel_name
        ref = tag
        message = rel_note

    meta = f"{ref} · {date_label}" if date_label else ref
    return {"repo": repo_name, "ref": ref, "message": message, "meta": meta}


def mood_for_outcome(outcome: str, scoreline: str) -> dict[str, str]:
    if outcome == "win":
        return {
            "outcome": "win",
            "score": scoreline,
            "note": "Three points quietly logged in the margins.",
        }
    if outcome == "draw":
        return {
            "outcome": "draw",
            "score": scoreline,
            "note": "Points shared; margins left intact.",
        }
    if outcome == "loss":
        return {
            "outcome": "loss",
            "score": scoreline,
            "note": "Currently refactoring in silence.",
        }
    return {
        "outcome": "idle",
        "score": scoreline,
        "note": "Between fixtures; kettle is on.",
    }


def fetch_arsenal_mood() -> dict[str, str]:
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
            comp = latest["competitions"][0]
            competitors = comp.get("competitors", [])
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
                    scoreline = f"Arsenal {a_goals}–{o_goals} {opp_name}"
                    if a_goals > o_goals:
                        return mood_for_outcome("win", scoreline)
                    if a_goals < o_goals:
                        return mood_for_outcome("loss", scoreline)
                    return mood_for_outcome("draw", scoreline)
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
                scoreline = f"Arsenal {a_goals}–{o_goals} {opp}"
                if a_goals > o_goals:
                    return mood_for_outcome("win", scoreline)
                if a_goals < o_goals:
                    return mood_for_outcome("loss", scoreline)
                return mood_for_outcome("draw", scoreline)
            except (ValueError, TypeError):
                pass

    return mood_for_outcome("idle", "Premier League feed offline")


def fetch_homelab_status() -> str:
    url = os.getenv("HOMELAB_STATUS_URL", "").strip()
    custom_note = os.getenv("HOMELAB_STATUS_TEXT", "").strip()
    if not url:
        return custom_note or "Quiet & humming"

    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            if 200 <= resp.status < 300:
                return custom_note or "All services reachable"
            return "Checking the rack"
    except (urllib.error.URLError, TimeoutError, OSError):
        return "Sleeping or out of reach"


def desk_glyph(state: str, stroke: str, accent: str) -> str:
    if state == "morning":
        return (
            f'<g transform="translate(0, 0)" fill="none" stroke="{stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M2 8h10v4a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>'
            f'<path d="M12 9.5h1.5a2 2 0 0 1 0 4H12"/>'
            f'<path d="M5 4.8c0-1 .8-1.4.8-2.3M8.5 4.8c0-1 .8-1.4.8-2.3" stroke="{accent}"/>'
            f'</g>'
        )
    if state == "afternoon":
        return (
            f'<g transform="translate(0, 0)" fill="none" stroke="{stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M2 4.5h4.5a2 2 0 0 1 2 2V16a1.5 1.5 0 0 0-1.5-1.5H2z"/>'
            f'<path d="M15 4.5h-4.5a2 2 0 0 0-2 2V16a1.5 1.5 0 0 1 1.5-1.5H15z"/>'
            f'<path d="M4.2 8h2.5M4.2 10.5h2.5M10.4 8h2.5" stroke="{accent}"/>'
            f'</g>'
        )
    return (
        f'<g transform="translate(0, 0)" fill="none" stroke="{stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'
        f'<path d="M12.8 11.4A5.6 5.6 0 0 1 5.6 4.2a5.8 5.8 0 1 0 7.2 7.2z"/>'
        f'<circle cx="12.5" cy="4.2" r="0.7" fill="{accent}" stroke="none"/>'
        f'</g>'
    )


def estimate_serif_word_width(word: str, em: float = 15.5) -> float:
    """Estimate proportional width for Georgia serif glyphs in pixels."""
    total = 0.0
    for ch in word:
        if ch in "iIljtfr.,;:'!|":
            total += 0.31
        elif ch in "()[]{}/\\-":
            total += 0.37
        elif ch in "mwWM":
            total += 0.88
        elif ch in "QGODHNUMCR":
            total += 0.76
        elif ch.isupper():
            total += 0.67
        elif ch.isdigit():
            total += 0.56
        elif ch in "—–":
            total += 0.92
        elif ch == "…":
            total += 0.88
        elif ch in "abcdeghknopqsuvxyz":
            total += 0.53
        else:
            total += 0.54
    return total * em


NEVER_END = re.compile(r"^(a|an|the|this|these|those|every|each|no|mr\.?|mrs\.?|ms\.?|dr\.?|st\.?|pp?\.|fig\.)$")
RARE_END = re.compile(r"^(of|to|in|on|at|by|for|with|from|into|onto|upon|about|over|under|than|via|per|like|my|your|his|her|its|our|their)$")
AVOID_END = re.compile(r"^(and|or|but|nor|as|if|so|i|we|you|he|she|it|they|is|am|are|was|were|be|been|not|very|more|most|such)$")


def rag_lines(
    text: str,
    column_width: float = 368.0,
    em: float = 15.5,
    limit: int = 10,
    max_lines: int = 2,
) -> list[dict[str, float | str]]:
    """Good Rag Natural DP line breaker (tracking ±10/1000em, word-space ±10%).

    For two-line entries (Good Rag §12), prefers lines of similar length or a
    slightly shorter last line while respecting phrase-bond rules and never
    leaving a one-word stub.
    """
    clean = re.sub(r"\s+", " ", text).strip()
    words = clean.split(" ") if clean else [""]
    space_w = 0.27 * em

    # Single-line fast path
    full_w = sum(estimate_serif_word_width(wd, em) for wd in words) + max(0, len(words) - 1) * space_w
    if full_w <= column_width:
        return [{"text": clean, "tracking": 0, "space": 0, "pct": round((full_w / column_width) * 100)}]

    # Truncate cleanly if text would exceed max_lines even at Natural tightest limit
    max_capacity = column_width * max_lines * (1 + limit / 100.0)
    if full_w > max_capacity and len(words) > 4:
        trimmed: list[str] = []
        acc = 0.0
        for wd in words:
            ww = estimate_serif_word_width(wd, em) + (space_w if trimmed else 0.0)
            if acc + ww > max_capacity - em:
                break
            trimmed.append(wd)
            acc += ww
        if trimmed:
            trimmed[-1] = trimmed[-1].rstrip(" .,;:") + "…"
            words = trimmed

    n = len(words)
    widths = [estimate_serif_word_width(wd, em) for wd in words]

    def bond(idx: int) -> float:
        if idx + 1 >= n:
            return 0.0
        c = re.sub(r"^\W+", "", words[idx].lower())
        nxt = words[idx + 1]
        if re.match(r"^[-–—]", nxt) or NEVER_END.match(c) or re.match(r"^[$£€]?\d[\d.,]*$", c):
            return 80.0
        if RARE_END.match(c):
            return 28.0
        if AVOID_END.match(c):
            return 18.0
        if words[idx][:1].isupper() and nxt[:1].isupper() and not re.search(r"[.!?,;:]$", words[idx]):
            return 12.0
        return 0.0

    def line_width(a: int, b: int) -> float:
        return sum(widths[a:b]) + max(0, b - a - 1) * space_w

    # Good Rag §12: for short two-line entries, balance line lengths cleanly
    if max_lines == 2 and n >= 3:
        best_split = None
        for k in range(1, n):
            w1 = line_width(0, k)
            w2 = line_width(k, n)
            # Ensure neither line overflows column_width (allow Natural tightening up to limit)
            chars1 = len(" ".join(words[:k]))
            give1 = ((k - 1) * space_w * limit) / 100.0 + (chars1 * em * limit) / 1000.0
            chars2 = len(" ".join(words[k:]))
            give2 = ((n - k - 1) * space_w * limit) / 100.0 + (chars2 * em * limit) / 1000.0
            if w1 > column_width + give1 or w2 > column_width + give2:
                continue
            # Prefer zero tracking unless tightening is required to fit
            u1 = 0.0 if w1 <= column_width else -(w1 - column_width) / max(give1, 1e-6)
            u2 = 0.0 if w2 <= column_width else -(w2 - column_width) / max(give2, 1e-6)
            # Good Rag §12: similar length, or slightly shorter second line
            diff_pct = ((w1 - w2) / column_width) * 100.0
            balance_cost = diff_pct * diff_pct * (0.45 if w1 >= w2 else 1.25)
            # Heavily avoid a widow or <30% stub on the second line
            stub_cost = (9000.0 if (n - k) == 1 else 0.0) + (180.0 if w2 < column_width * 0.30 else 0.0)
            spacing_cost = 16.0 * (u1 * u1 + u2 * u2)
            # Slight bonus for breaking cleanly after punctuation
            punct_bonus = -10.0 if re.search(r"[,:;—–]$", words[k - 1]) else 0.0
            score = balance_cost + stub_cost + spacing_cost + bond(k - 1) + punct_bonus
            if best_split is None or score < best_split[0]:
                best_split = (score, k, u1, w1, w2)

        if best_split is not None:
            _, k, u1, w1, w2 = best_split
            tracking = round(u1 * limit)
            space = round(u1 * limit)
            return [
                {
                    "text": " ".join(words[:k]),
                    "tracking": tracking,
                    "space": space,
                    "pct": round((w1 / column_width) * 100),
                },
                {
                    "text": " ".join(words[k:]),
                    "tracking": 0,
                    "space": 0,
                    "pct": round((w2 / column_width) * 100),
                },
            ]

    best = None
    for e in range(0, 9):
        edge = column_width * (1.0 - e / 100.0)
        at: list[list[dict | None]] = [[] for _ in range(n + 1)]
        at[0].append({"cost": e * e * 1.5, "u": None, "prev": None, "a": 0, "b": 0, "len": 0.0})
        for a in range(n):
            if not at[a]:
                continue
            for b in range(a + 1, n + 1):
                is_last = b == n
                gaps = b - a - 1
                lw = line_width(a, b)
                chars = len(" ".join(words[a:b]))
                give = (gaps * space_w * limit) / 100.0 + (chars * em * limit) / 1000.0
                if give <= 0:
                    u = 0.0
                elif lw > edge:
                    u = -(lw - edge) / give
                elif is_last:
                    u = 0.0
                else:
                    u = min(1.0, (edge - lw) / give)
                if u < -1.0:
                    if gaps:
                        break
                    u = 0.0
                short = 0.0 if is_last else max(0.0, ((edge - lw - u * give) / column_width) * 100.0)
                dent = max(0.0, short - 4.0)
                cost = short * short + 8.0 * dent * dent + 16.0 * u * u + (0.0 if is_last else bond(b - 1))
                if is_last and a > 0:
                    cost += (0.0 if gaps else 9000.0) + (60.0 if lw < column_width * 0.25 else 0.0)
                for prev in at[a]:
                    if prev is None:
                        continue
                    jump = 0.0 if prev["u"] is None or is_last else 20.0 * (prev["u"] - u) ** 2
                    total_cost = prev["cost"] + cost + jump
                    if len(at[b]) == 0 or total_cost < at[b][0]["cost"]:  # type: ignore[index]
                        at[b] = [{
                            "cost": total_cost,
                            "u": u,
                            "prev": prev,
                            "a": a,
                            "b": b,
                            "len": (lw + u * give) / column_width,
                        }]
        for cand in at[n]:
            if cand is not None and (best is None or cand["cost"] < best["cost"]):
                best = cand

    out: list[dict[str, float | str]] = []
    cur = best
    while cur is not None and cur["prev"] is not None:
        u_val = float(cur["u"] or 0.0)
        is_final = len(out) == 0
        tracking = 0 if is_final else round(u_val * limit)
        space = 0 if is_final else round(u_val * limit)
        out.insert(0, {
            "text": " ".join(words[int(cur["a"]):int(cur["b"])]),
            "tracking": tracking,
            "space": space,
            "pct": round(float(cur["len"]) * 100),
        })
        cur = cur["prev"]
    return out


def svg_spacing_attrs(line: dict[str, float | str], em: float = 15.5) -> str:
    attrs = ""
    tracking = int(line["tracking"])
    space = int(line["space"])
    if tracking != 0:
        attrs += f' letter-spacing="{tracking / 1000:.4f}em"'
    if space != 0:
        space_em = (space / 100.0) * 0.25
        attrs += f' word-spacing="{space_em:.4f}em"'
    return attrs


def esc(value: str) -> str:
    return html.escape(str(value), quote=True)


def theme_palette(mode: str) -> dict[str, str]:
    if mode == "dark":
        return {
            "bg": "#0F130E",
            "bg_inner": "#131812",
            "border": "#2A3626",
            "rule": "#232D20",
            "ink": "#ECEBE4",
            "accent": "#8FB87B",
            "muted": "#8B9985",
            "subtle": "#657360",
            "badge_bg": "#1A2218",
            "ledger_tint": "#141A13",
            "hole": "#0A0D09",
        }
    return {
        "bg": "#F9FDF7",
        "bg_inner": "#F4F9F0",
        "border": "#C5D4BF",
        "rule": "#DCE6D7",
        "ink": "#1B2418",
        "accent": "#226E00",
        "muted": "#4F6648",
        "subtle": "#72876A",
        "badge_bg": "#EFF6EB",
        "ledger_tint": "#F2F8EE",
        "hole": "#E7EFE3",
    }


def render_notebook_svg(
    mode: str,
    state_key: str,
    work: dict[str, str],
    homelab: str,
    match: dict[str, str],
    now_ist: datetime,
) -> str:
    p = theme_palette(mode)
    state = DESK_STATES[state_key]
    msg_lines = rag_lines(work["message"], column_width=368.0, em=15.5, limit=10, max_lines=2)
    stamp_date = now_ist.strftime("%d %b %Y")
    stamp_time = now_ist.strftime("%H:%M IST")
    folio_no = now_ist.strftime("%Y.%j")

    line_1 = esc(str(msg_lines[0]["text"]))
    line_1_attrs = svg_spacing_attrs(msg_lines[0])
    if len(msg_lines) > 1:
        line_2 = esc(str(msg_lines[1]["text"]))
        line_2_attrs = svg_spacing_attrs(msg_lines[1])
        line_2_svg = f'<text x="36" y="157" font-family="Georgia, \'Times New Roman\', serif" font-size="15.5" fill="{p["ink"]}"{line_2_attrs}>{line_2}</text>'
        meta_y = 183
    else:
        line_2_svg = ""
        meta_y = 163

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="820" height="278" viewBox="0 0 820 278" role="img" aria-label="Lab Notebook index card for Arabinda07">
  <title>Arabinda07 — Lab Notebook</title>
  <rect x="0.75" y="0.75" width="818.5" height="276.5" rx="4" fill="{p["bg"]}" stroke="{p["border"]}" stroke-width="1.2"/>
  <rect x="6" y="6" width="808" height="266" rx="2" fill="none" stroke="{p["rule"]}" stroke-width="0.9"/>

  <!-- Subtle bottom ledger strip -->
  <rect x="6.5" y="210" width="807" height="61.5" rx="1" fill="{p["ledger_tint"]}"/>

  <!-- Horizontal archival rules -->
  <line x1="28" y1="54" x2="792" y2="54" stroke="{p["border"]}" stroke-width="1"/>
  <line x1="28" y1="210" x2="792" y2="210" stroke="{p["border"]}" stroke-width="1"/>

  <!-- Faint ruled index lines in upper notes section -->
  <line x1="28" y1="92" x2="412" y2="92" stroke="{p["rule"]}" stroke-width="0.75" stroke-dasharray="2 3"/>
  <line x1="464" y1="92" x2="792" y2="92" stroke="{p["rule"]}" stroke-width="0.75" stroke-dasharray="2 3"/>

  <!-- Vertical column rule -->
  <line x1="438" y1="70" x2="438" y2="196" stroke="{p["rule"]}" stroke-width="1"/>

  <!-- Card Header -->
  <text x="36" y="36" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" letter-spacing="1.6" fill="{p["accent"]}">LAB NOTEBOOK · INDEX CARD</text>
  <text x="752" y="36" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="0.8" fill="{p["muted"]}">NO. {esc(folio_no)}</text>
  <circle cx="776" cy="32" r="6" fill="{p["hole"]}" stroke="{p["border"]}" stroke-width="1"/>

  <!-- Left Column: Currently Building -->
  <text x="36" y="83" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="{p["muted"]}">I. CURRENTLY BUILDING</text>
  <text x="36" y="113" font-family="Georgia, \'Times New Roman\', serif" font-size="18.5" font-weight="700" fill="{p["accent"]}">{esc(work["repo"])}</text>
  <text x="36" y="137" font-family="Georgia, \'Times New Roman\', serif" font-size="15.5" fill="{p["ink"]}"{line_1_attrs}>{line_1}</text>
  {line_2_svg}
  <text x="36" y="{meta_y}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="{p["subtle"]}">{esc(work["meta"])}</text>

  <!-- Right Column: Desk State & Homelab -->
  <text x="464" y="83" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="{p["muted"]}">II. DESK &amp; HOMELAB</text>
  <g transform="translate(464, 98)">
    {desk_glyph(state_key, p["accent"], p["muted"])}
  </g>
  <text x="490" y="113" font-family="Georgia, \'Times New Roman\', serif" font-size="16" font-weight="700" fill="{p["ink"]}">{esc(state["label"])}</text>
  <text x="464" y="139" font-family="Georgia, \'Times New Roman\', serif" font-size="14.5" fill="{p["muted"]}">Homelab — <tspan fill="{p["ink"]}">{esc(homelab)}</tspan></text>
  <text x="464" y="165" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="{p["subtle"]}">{esc(state["window"])} · Synced {esc(stamp_time)}</text>
  <text x="464" y="185" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="{p["subtle"]}">Updated quietly every 6 hours</text>

  <!-- Bottom Ledger: Matchday Mood -->
  <text x="36" y="236" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="{p["muted"]}">III. MATCHDAY MOOD</text>
  <text x="200" y="236" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" fill="{p["accent"]}">{esc(match["score"])}</text>
  <text x="36" y="257" font-family="Georgia, \'Times New Roman\', serif" font-size="14.5" font-style="italic" fill="{p["ink"]}">“{esc(match["note"])}”</text>
  <text x="784" y="256" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="{p["subtle"]}">{esc(stamp_date)}</text>
</svg>
'''


def render_hero_state_svg(mode: str, state_key: str, now_ist: datetime) -> str:
    p = theme_palette(mode)
    state = DESK_STATES[state_key]
    stamp = now_ist.strftime("%d %b %Y · %H:%M IST")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="820" height="44" viewBox="0 0 820 44" role="img" aria-label="Desk state caption">
  <rect x="0.5" y="0.5" width="819" height="43" rx="3" fill="{p["bg"]}" stroke="{p["border"]}" stroke-width="1"/>
  <g transform="translate(18, 13)">
    {desk_glyph(state_key, p["accent"], p["muted"])}
  </g>
  <text x="44" y="26" font-family="Georgia, \'Times New Roman\', serif" font-size="13.5" font-style="italic" fill="{p["ink"]}">{esc(state["folio"])} — {esc(state["label"])}</text>
  <text x="802" y="26" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="{p["muted"]}">{esc(stamp)}</text>
</svg>
'''


def update_colophon_in_readme(now_ist: datetime) -> bool:
    if not README_PATH.exists():
        return False
    content = README_PATH.read_text(encoding="utf-8")
    pattern = re.compile(r"(<!-- COLOPHON:START -->)([\s\S]*?)(<!-- COLOPHON:END -->)")
    if not pattern.search(content):
        return False
    formatted_date = now_ist.strftime("%d %b %Y, %H:%M IST")
    replacement_body = (
        f"\n<sub>Typeset via GitHub Actions • Last synced {formatted_date}.</sub>\n"
    )
    updated = pattern.sub(rf"\1{replacement_body}\3", content, count=1)
    if updated != content:
        README_PATH.write_text(updated, encoding="utf-8")
        return True
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Render living profile SVGs for Arabinda07.")
    parser.add_argument("--user", default=os.getenv("GITHUB_USER", "Arabinda07"))
    parser.add_argument("--priority-repo", default=os.getenv("PRIORITY_REPO", "Reflections"))
    parser.add_argument("--state", choices=list(DESK_STATES.keys()), default=None)
    parser.add_argument("--offline-sample", action="store_true", help="Skip network calls.")
    args = parser.parse_args()

    now_ist = datetime.now(timezone.utc).astimezone(IST)
    state_key = resolve_desk_state(now_ist, args.state)

    if args.offline_sample:
        work = {
            "repo": args.priority_repo,
            "ref": "HEAD",
            "message": "Quietly tending the notebook between commits.",
            "meta": f"github.com/{args.user}",
        }
        match = mood_for_outcome("idle", "Awaiting next sync")
        homelab = "Quiet & humming"
    else:
        work = fetch_latest_work(args.user, args.priority_repo)
        match = fetch_arsenal_mood()
        homelab = fetch_homelab_status()

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    (ASSETS_DIR / "notebook-light.svg").write_text(
        render_notebook_svg("light", state_key, work, homelab, match, now_ist),
        encoding="utf-8",
    )
    (ASSETS_DIR / "notebook-dark.svg").write_text(
        render_notebook_svg("dark", state_key, work, homelab, match, now_ist),
        encoding="utf-8",
    )
    (ASSETS_DIR / "hero-state-light.svg").write_text(
        render_hero_state_svg("light", state_key, now_ist),
        encoding="utf-8",
    )
    (ASSETS_DIR / "hero-state-dark.svg").write_text(
        render_hero_state_svg("dark", state_key, now_ist),
        encoding="utf-8",
    )

    update_colophon_in_readme(now_ist)
    print(f"Rendered Lab Notebook & hero state SVGs for state={state_key} ({now_ist.isoformat()}).")


if __name__ == "__main__":
    main()
