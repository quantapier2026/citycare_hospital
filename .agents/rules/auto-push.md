---
trigger: always_on
description: Commit, rebase on latest changes, and push every code edit to GitHub.
---

After creating, modifying, or deleting any code file:
1. Run `git add -A`
2. Run `git commit -m "<short descriptive message>"` (do not use `"chore: update code via Antigravity"`)
3. Run `git pull --rebase origin main`
4. Run `git push origin main`
Always run these commands automatically at the end of every coding prompt.
