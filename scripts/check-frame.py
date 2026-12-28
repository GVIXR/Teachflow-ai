#!/usr/bin/env python3
"""Fail fast if a captured frame is blank, too small, or not render-ready."""

from __future__ import annotations

import sys

from PIL import Image, ImageStat


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: check-frame.py <image.png>", file=sys.stderr)
        return 2
    image = Image.open(sys.argv[1]).convert("RGB")
    if image.width < 960 or image.height < 560:
        print(f"frame too small: {image.size}", file=sys.stderr)
        return 1
    stats = ImageStat.Stat(image)
    if max(stats.stddev) < 8:
        print(f"frame looks blank: stddev={stats.stddev}", file=sys.stderr)
        return 1
    if sum(stats.mean) < 30:
        print(f"frame is nearly black: mean={stats.mean}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
