#!/usr/bin/env python3
"""Validate screenshot dimensions, content, and Light/Dark separation."""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageStat

DASHBOARD_SIZE = (1366, 716)
SIDEBAR_SIZE = (260, 716)


def load(path: Path) -> tuple[Image.Image, ImageStat.Stat]:
    image = Image.open(path).convert("RGB")
    return image, ImageStat.Stat(image)


def main() -> int:
    if len(sys.argv) != 5:
        print(
            "usage: validate-screenshots.py <out-dir> <sha> <run-id> <attempt>",
            file=sys.stderr,
        )
        return 2

    out = Path(sys.argv[1])
    sha, run_id, attempt = sys.argv[2], sys.argv[3], sys.argv[4]
    files = {
        "dashboard-light": out / "dashboard-light.png",
        "dashboard-dark": out / "dashboard-dark.png",
        "sidebar-light": out / "sidebar-light.png",
        "sidebar-dark": out / "sidebar-dark.png",
    }
    expected = {
        "dashboard-light": DASHBOARD_SIZE,
        "dashboard-dark": DASHBOARD_SIZE,
        "sidebar-light": SIDEBAR_SIZE,
        "sidebar-dark": SIDEBAR_SIZE,
    }

    errors: list[str] = []
    metrics: dict[str, object] = {}
    images: dict[str, Image.Image] = {}
    stats: dict[str, ImageStat.Stat] = {}

    for name, path in files.items():
        if not path.exists():
            errors.append(f"missing: {path}")
            continue
        if path.stat().st_size < 10_000:
            errors.append(f"too small: {path} ({path.stat().st_size} bytes)")
        image, stat = load(path)
        images[name] = image
        stats[name] = stat
        if image.size != expected[name]:
            errors.append(f"bad dimensions {name}: {image.size} != {expected[name]}")
        metrics[name] = {
            "bytes": path.stat().st_size,
            "width": image.width,
            "height": image.height,
            "mean": [round(value, 2) for value in stat.mean],
            "stddev": [round(value, 2) for value in stat.stddev],
        }

    if len(images) == 4:
        light_mean = sum(stats["dashboard-light"].mean) / 3
        dark_mean = sum(stats["dashboard-dark"].mean) / 3
        if light_mean <= 100:
            errors.append(f"Light dashboard is not light: mean={light_mean:.1f}")
        if dark_mean >= 80:
            errors.append(f"Dark dashboard is not dark: mean={dark_mean:.1f}")
        if light_mean - dark_mean < 60:
            errors.append(
                f"Light/Dark separation too small: {light_mean:.1f} vs {dark_mean:.1f}"
            )

    result = {
        "status": "failed" if errors else "passed",
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "commit": sha,
        "workflowRun": run_id,
        "attempt": int(attempt),
        "images": metrics,
        "errors": errors,
    }
    (out / "validation.json").write_text(
        json.dumps(result, indent=2) + "\n", encoding="utf-8"
    )

    if errors:
        for error in errors:
            print(f"ERROR: {error}", file=sys.stderr)
        return 1

    print(
        "Screenshots valid: 1366x716 dashboards, 260x716 sidebars, "
        f"light mean={sum(stats['dashboard-light'].mean)/3:.1f}, "
        f"dark mean={sum(stats['dashboard-dark'].mean)/3:.1f}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
