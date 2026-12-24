#!/usr/bin/env python3
"""Replace the managed screenshot block in README.md with a verified capture.

The block is delimited by:
  <!-- ui-screenshots:start -->
  <!-- ui-screenshots:end -->
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

START = "<!-- ui-screenshots:start -->"
END = "<!-- ui-screenshots:end -->"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("readme")
    parser.add_argument("commit")
    parser.add_argument("run_id")
    parser.add_argument("attempt")
    args = parser.parse_args()

    readme = Path(args.readme)
    text = readme.read_text(encoding="utf-8")
    if START not in text or END not in text:
        print(
            "README is missing ui-screenshots start/end markers",
            file=sys.stderr,
        )
        return 1

    generated = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    block = f"""<!-- ui-screenshots:start -->
**Latest verified capture:** commit `{args.commit}` · workflow run `{args.run_id}` · attempt `{args.attempt}` · generated {generated}.

### Dashboard

![Dashboard — Light](docs/screenshots/dashboard-light.png)

_Light theme: dashboard with numbered resource/provider/active cards and the AI providers / recent resources panels._

![Dashboard — Dark](docs/screenshots/dashboard-dark.png)

_Dark theme: the same layout on layered charcoal surfaces with controlled light outlines._

### Sidebar / navigation

![Sidebar — Light](docs/screenshots/sidebar-light.png)

_Light theme: grouped navigation, active Dashboard state, brand card, and theme footer._

![Sidebar — Dark](docs/screenshots/sidebar-dark.png)

_Dark theme: the same navigation structure with charcoal surfaces and strong active-state treatment._
<!-- ui-screenshots:end -->"""

    start = text.index(START)
    end = text.index(END, start) + len(END)
    readme.write_text(text[:start] + block + text[end:], encoding="utf-8")
    print(f"Updated {readme} with screenshots for {args.commit}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
