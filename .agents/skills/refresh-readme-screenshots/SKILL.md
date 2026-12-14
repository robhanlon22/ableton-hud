---
name: refresh-readme-screenshots
description: Refresh the Ableton HUD README screenshot table and PNGs from the published GitHub Pages Playwright report. Use for requests to update the macOS and Windows smoke images.
---

# Refresh README screenshots

Confirm the [published report](https://robhanlon22.github.io/ableton-hud/)
includes the intended change. Pages updates after a successful run on `main`.
For an unmerged change, use that PR's Playwright artifacts as review evidence.

Run the refresh script from the repository root.

```sh
python3 .agents/skills/refresh-readme-screenshots/scripts/refresh_readme_screenshots.py
```

The script writes images as it downloads them, updates the README and removes
legacy single-column images. If it fails, check for partial changes before
retrying. Use `--report-url` for another report root or
`--repo-root` for a different checkout.

Inspect the five rows in the README and all ten PNGs in `docs/screenshots/`.
Each row should show the same state on macOS and Windows. Check playing,
stopped, disconnected, remaining and compact. Keep the generated cache keys
and the table markers. Follow the [repository checks](../../../docs/QUALITY.md).
