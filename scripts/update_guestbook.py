#!/usr/bin/env python3
"""Zero-server Guestbook updater powered by GitHub Issues.

Parses a newly opened issue formatted with .github/ISSUE_TEMPLATE/guestbook.yml,
strictly sanitizes all fields, keeps the 3 most recent entries inside the
<!-- GUESTBOOK:START --> ... <!-- GUESTBOOK:END --> markers in README.md, posts
a quiet thank-you comment, and closes the issue.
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
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
README_PATH = ROOT / "README.md"
IST = ZoneInfo("Asia/Kolkata")
MAX_ENTRIES = 3
MAX_NOTE_LEN = 120
MAX_TITLE_LEN = 56
MAX_NAME_LEN = 32


def clean_text(raw: str, max_len: int) -> str:
    text = re.sub(r"<!--[\s\S]*?-->", "", raw)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"[\r\n\t]+", " ", text)
    text = re.sub(r"[`*_~|<>\\]", "", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        text = text[: max_len - 1].rstrip(" .,;:") + "…"
    return html.escape(text, quote=False)


def clean_url(raw: str) -> str:
    candidate = raw.strip()
    if not candidate or candidate.lower() in {"_no response_", "none", "n/a"}:
        return ""
    try:
        parsed = urlparse(candidate)
    except ValueError:
        return ""
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return ""
    return candidate.replace(")", "%29").replace("(", "%28").replace(" ", "%20")


def parse_issue_form(body: str) -> dict[str, str]:
    sections: dict[str, str] = {}
    current_heading = ""
    buffer: list[str] = []

    for line in body.replace("\r\n", "\n").splitlines():
        heading_match = re.match(r"^###\s+(.+)$", line.strip())
        if heading_match:
            if current_heading:
                sections[current_heading] = "\n".join(buffer).strip()
            current_heading = heading_match.group(1).strip().lower()
            buffer = []
        else:
            buffer.append(line)

    if current_heading:
        sections[current_heading] = "\n".join(buffer).strip()

    def pick(keys: tuple[str, ...]) -> str:
        for heading, val in sections.items():
            if any(k in heading for k in keys):
                return "" if val.strip().lower() == "_no response_" else val.strip()
        return ""

    note = pick(("note", "message", "recommend")) or body.strip()
    link = pick(("link", "url", "book", "paper"))
    name = pick(("display name", "name"))
    return {"note": note, "link": link, "name": name}


def format_entry(note: str, author: str, date_str: str, link: str = "") -> str:
    safe_note = clean_text(note, MAX_NOTE_LEN)
    safe_author = clean_text(author, MAX_NAME_LEN) or "anonymous"
    safe_url = clean_url(link)
    if safe_url:
        return f"- “{safe_note}” ([link]({safe_url})) — *{safe_author}*, {date_str}"
    return f"- “{safe_note}” — *{safe_author}*, {date_str}"


def update_readme_guestbook(entry_line: str) -> bool:
    if not README_PATH.exists():
        raise FileNotFoundError(f"Missing {README_PATH}")

    content = README_PATH.read_text(encoding="utf-8")
    pattern = re.compile(r"(<!-- GUESTBOOK:START -->)([\s\S]*?)(<!-- GUESTBOOK:END -->)")
    match = pattern.search(content)
    if not match:
        raise ValueError("README.md is missing <!-- GUESTBOOK:START --> / <!-- GUESTBOOK:END --> markers")

    existing_lines = [
        line.strip()
        for line in match.group(2).splitlines()
        if line.strip().startswith("- “")
    ]
    next_entries = [entry_line, *existing_lines][:MAX_ENTRIES]
    replacement_block = "\n" + "\n".join(next_entries) + "\n"
    updated = pattern.sub(rf"\1{replacement_block}\3", content, count=1)
    if updated != content:
        README_PATH.write_text(updated, encoding="utf-8")
        return True
    return False


def github_api(method: str, path: str, token: str, payload: dict | None = None) -> None:
    url = f"https://api.github.com{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "arabinda07-guestbook-bot/1.0",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp.read()
    except urllib.error.HTTPError as exc:
        print(f"GitHub API error ({exc.code}) on {method} {path}: {exc.reason}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Append a guestbook issue note to README.md.")
    parser.add_argument("--dry-run", action="store_true", help="Print formatted entry without writing README.")
    parser.add_argument("--note", default=None)
    parser.add_argument("--author", default=None)
    parser.add_argument("--link", default="")
    args = parser.parse_args()

    event: dict = {}
    event_path = os.getenv("GITHUB_EVENT_PATH", "").strip()
    if event_path and Path(event_path).exists():
        event = json.loads(Path(event_path).read_text(encoding="utf-8"))

    issue = event.get("issue", {})
    issue_number = issue.get("number") or os.getenv("ISSUE_NUMBER", "")
    author_handle = (
        args.author
        or issue.get("user", {}).get("login")
        or os.getenv("ISSUE_AUTHOR", "reader")
    )
    body = issue.get("body") or os.getenv("ISSUE_BODY", "")
    parsed = parse_issue_form(body)

    note_text = args.note if args.note is not None else (parsed["note"] or issue.get("title", ""))
    display_name = args.author or parsed["name"] or f"@{author_handle}"
    link = args.link or parsed["link"]

    if not clean_text(note_text, MAX_NOTE_LEN):
        print("Skipping empty guestbook note.")
        return

    date_str = datetime.now(timezone.utc).astimezone(IST).strftime("%b %Y")
    entry_line = format_entry(note_text, display_name, date_str, link)

    if args.dry_run:
        print(entry_line)
        return

    changed = update_readme_guestbook(entry_line)
    print(f"Guestbook updated={changed}: {entry_line}")

    token = os.getenv("GITHUB_TOKEN", "").strip()
    repo = os.getenv("GITHUB_REPOSITORY", "").strip()
    if token and repo and issue_number:
        github_api(
            "POST",
            f"/repos/{repo}/issues/{issue_number}/comments",
            token,
            {
                "body": (
                    "Thank you for leaving a note in the margin. "
                    "Your entry has been added to the rotating Recent Notes block on the profile README."
                )
            },
        )
        github_api(
            "PATCH",
            f"/repos/{repo}/issues/{issue_number}",
            token,
            {"state": "closed", "state_reason": "completed"},
        )


if __name__ == "__main__":
    main()
