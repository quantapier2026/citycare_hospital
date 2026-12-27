---
trigger: always_on
description: Automatically commit and push every code edit to GitHub.
---

After creating, modifying, or deleting any code file:
1. Run `git add -A`
2. Run `git commit -m "chore: update code via Antigravity"`
3. Run `git push origin main`
Always run these commands automatically at the end of every coding prompt.
