#!/usr/bin/env python3
"""Create a deterministic, isolated TeachFlow AI demo database.

Usage:
  python3 scripts/seed-demo-data.py <path-to-teachflow.sqlite3> <light|dark|system>

The app stores its database under $XDG_DATA_HOME/com.teachflow.ai/teachflow.sqlite3.
This script only seeds UI data; it does not modify application code or backend contracts.
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys

SCHEMA = """
CREATE TABLE IF NOT EXISTS preferences (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('cloud', 'local')),
    protocol TEXT NOT NULL,
    base_url TEXT NOT NULL,
    model TEXT NOT NULL,
    credential TEXT NOT NULL DEFAULT 'none'
        CHECK (credential IN ('none', 'stored')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS resources (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    language TEXT NOT NULL,
    content TEXT NOT NULL,
    metadata TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""

SCHEMA_VERSION = 2  # Must match src-tauri/src/db/migrations.rs::LATEST_VERSION
FIXED_MS = 1_767_225_600_000  # 2026-01-01T00:00:00Z
FIXED_ISO = "2026-01-01T00:00:00.000Z"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("database")
    parser.add_argument("theme", choices=["light", "dark", "system"])
    args = parser.parse_args()

    if args.theme not in {"light", "dark", "system"}:
        print(f"Unsupported theme: {args.theme}", file=sys.stderr)
        return 2

    parent = os.path.dirname(os.path.abspath(args.database))
    os.makedirs(parent, exist_ok=True)

    content = json.dumps(
        {
            "title": "Matrix Quiz — Fractions",
            "questions": [
                {
                    "type": "multiple-choice",
                    "prompt": "What is 1/2 + 1/4?",
                    "options": ["1/3", "3/4", "2/4", "1/4"],
                    "correctOption": 1,
                    "explanation": "Common denominator 4: 2/4 + 1/4 = 3/4.",
                }
            ],
        },
        ensure_ascii=False,
    )
    metadata = json.dumps(
        {
            "createdAt": FIXED_ISO,
            "updatedAt": FIXED_ISO,
            "language": "en",
            "subject": "Mathematics",
            "topic": "Fractions",
            "educationLevel": "vocational",
            "grade": 10,
            "tags": ["matrix", "fractions"],
            "origin": {
                "workflowId": "quiz-generator",
                "workflowVersion": 1,
                "executionId": "matrix-001",
                "provider": {
                    "providerId": "demo-openai",
                    "label": "OpenAI Production",
                    "kind": "cloud",
                    "model": "gpt-4o",
                },
            },
        },
        ensure_ascii=False,
    )
    preferences = {
        "activeProviderId": "demo-openai",
        "defaultEducationLevel": "vocational",
        "defaultOutputLanguage": "en",
        "uiLocale": "en",
        "uiTheme": args.theme,
        "workflowRouting": {},
    }

    con = sqlite3.connect(args.database)
    try:
        con.executescript(SCHEMA)
        con.execute(
            """
            INSERT INTO preferences (id, data, updated_at)
            VALUES (1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                data = excluded.data,
                updated_at = excluded.updated_at
            """,
            (json.dumps(preferences, ensure_ascii=False), FIXED_MS),
        )
        con.execute(
            """
            INSERT INTO providers
                (id, label, kind, protocol, base_url, model, credential,
                 created_at, updated_at)
            VALUES (?, ?, 'cloud', 'openai', ?, ?, 'none', ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                label = excluded.label,
                kind = excluded.kind,
                protocol = excluded.protocol,
                base_url = excluded.base_url,
                model = excluded.model,
                credential = excluded.credential,
                created_at = excluded.created_at,
                updated_at = excluded.updated_at
            """,
            (
                "demo-openai",
                "OpenAI Production",
                "https://api.openai.com/v1",
                "gpt-4o",
                FIXED_ISO,
                FIXED_ISO,
            ),
        )
        con.execute(
            """
            INSERT INTO resources
                (id, kind, title, subject, language, content, metadata,
                 created_at, updated_at)
            VALUES (?, 'quiz', ?, ?, 'en', ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                kind = excluded.kind,
                title = excluded.title,
                subject = excluded.subject,
                language = excluded.language,
                content = excluded.content,
                metadata = excluded.metadata,
                created_at = excluded.created_at,
                updated_at = excluded.updated_at
            """,
            (
                "demo-matrix-fractions",
                "Matrix Quiz — Fractions",
                "Mathematics",
                content,
                metadata,
                FIXED_ISO,
                FIXED_ISO,
            ),
        )
        con.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
        con.commit()
    finally:
        con.close()

    print(f"Seeded {args.database} with theme={args.theme}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
