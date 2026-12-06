#!/usr/bin/env python3
"""Fail if likely AWS access key material appears in tracked paths."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = [
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"aws_secret_access_key\s*=", re.I),
]
SKIP_DIRS = {".git", ".terraform", "node_modules", "dist", ".build"}
SKIP_SUFFIX = {".zip", ".png", ".jpg", ".lock"}


def main() -> int:
    hits: list[str] = []
    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.suffix in SKIP_SUFFIX:
            continue
        if path.name.endswith(".tfstate"):
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for pat in PATTERNS:
            if pat.search(text):
                hits.append(f"{path.relative_to(ROOT)}: matched {pat.pattern}")
    if hits:
        print("Secret scan FAILED:")
        for h in hits:
            print(" ", h)
        return 1
    print("Secret scan OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())