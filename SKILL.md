---
name: reading-universe
description: Generate or refresh a local Reading Universe dashboard and shareable reading wall from the current user's WeChat Reading account, or generate a labeled mock report for a demo. Use for reading calendars, time-of-day reading and notes, bookshelf progress, profiles, recommendations, and PNG reading walls.
---

# Reading Universe

Generate a portable report with two pages: 阅读总览 and 阅读墙. Resolve commands from this skill directory. Node.js 22+ is required; the generator has no npm dependencies.

1. For a mock or interview demo, run `node scripts/reading-universe.mjs demo` and return the resulting HTML. Mock and real reports use separate output directories.
2. For the user's account, confirm `WEREAD_API_KEY` is set in the execution environment without printing it. If missing, point the user to the [official WeChat Reading authorization page](https://weread.qq.com/r/weread-skills) and ask them to set it locally. Run `node scripts/reading-universe.mjs sync`; it reads from the official gateway. Pass `--since YEAR` for a wider history or `--name NAME` and `--avatar PATH` if requested.
3. Read [profiles and recommendations](references/intelligence.md) when generating the AI profile. Use the minimized `evidence.json` produced by the sync. Generate an evidence-backed profile with your own model, then run `node scripts/reading-universe.mjs render --profile output/personal/profile.json`. If evidence is insufficient, keep the generated statistics-based profile. Ask the user before enabling `--note-evidence` if model processing involves transmitting note samples.
4. Return the local HTML path and relevant coverage limits. If the file link will not open, run `node scripts/preview.mjs` and provide the matching local URL, `http://127.0.0.1:8765/demo` or `http://127.0.0.1:8765/personal`. For a PNG, open 阅读墙, choose the time range and modules, then use 预览导出 to copy or download the image. Refresh with another `sync` and regenerate the profile from the new evidence.

Keep personal reports and credentials in the user's environment. Keep the report's unavailable or partial data labels. Avoid inferring missing history from the current bookshelf, inserting real account data into samples, or uploading reports for the user.

In 时段阅读, a timestamp on a book comes from the user's saved note or highlight, not from a continuous reading session. Hourly totals may be available only for all history; don't present them as totals for the selected year or month. The stories are local and excluded from 阅读墙 and its PNG.
