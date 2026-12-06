"""Patch demo ui/src/lib/api.ts for Cognito JWT + /api base URL."""

from __future__ import annotations

import re
import sys
from pathlib import Path

HEADER = '''import { getAccessToken } from "./auth";

const API = import.meta.env.VITE_API_URL ?? "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    throw new Error("Not signed in");
  }
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text.slice(0, 200) || res.statusText);
  }
  return res.json() as Promise<T>;
}
'''

def main() -> None:
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2])
    text = src.read_text(encoding="utf-8")
    text = re.sub(r"^const API =.*?^}\r?\n", HEADER, text, count=1, flags=re.MULTILINE | re.DOTALL)
    if "getAccessToken" not in text:
        raise SystemExit("patch failed: request block not replaced")
    extra = '''
export function loadDemo(fixture: DemoFixture) {
  const id = fixture === "enterprise" ? "enterprise" : "aws";
  return request<LoadResult>("/admin/active-fixture", {
    method: "POST",
    body: JSON.stringify({ fixture_id: id }),
  });
}
'''
    text = re.sub(
        r"export function loadDemo\(fixture: DemoFixture\) \{[\s\S]*?\n\}",
        extra.strip(),
        text,
        count=1,
    )
    dst.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()