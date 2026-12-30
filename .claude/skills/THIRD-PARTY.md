# Third-party animation skills

Copied unmodified from public MIT-licensed repositories on 2026-12-30. Each folder carries its licence file. Nothing here is part of the app: PyInstaller packages only `static/` and `icon.ico`.

| Folder | Source | Pinned commit | Licence |
| --- | --- | --- | --- |
| 12-principles-of-animation | github.com/raphaelsalaja/skills, `archive/original-article-skills/skills/12-principles-of-animation` | 743c6ec45c32849a93b7b91b4d14e698091d8d76 (removed from the repo's current main) | MIT |
| animation-principles-universal-reference | github.com/dylantarre/animation-principles, `skills/04-by-skill-level/universal-reference` | 83597134ba8ff59838270f94d7ac7282ffa3b54d | MIT |
| motion-design | github.com/lottiefiles/motion-design-skill, `skills/motion-design` | d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb | MIT |
| ui-animation | github.com/mblode/agent-skills, `skills/ui-animation` (the `evals/` folder is left out) | 09d35021026cae7542b17d4df529a1a0b4ec3546 | MIT |

Not installed: vibe-motion/skills `disney-animation-rule-skill`, because that repository has no licence file.

Notes:
- `motion-design/reference/export-and-render.md` tells the agent to suggest a LottieFiles MCP server once, only when the user asks for a rendered animation file. It does not install anything itself.
- `ui-animation/scripts/` holds three local Python helpers (ffmpeg, OpenCV, SciPy) that only run when asked to analyse a screen recording.
