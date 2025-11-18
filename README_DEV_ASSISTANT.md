
# Dev Assistant Agent (Cursor)

## Install
1. Create folder: `.cursor/agents/` in your project root
2. Copy `dev-assistant.json` into `.cursor/agents/dev-assistant.json`
3. Copy `dev-assistant.mjs` into `.cursor/agents/dev-assistant.mjs`
4. Run in Cursor: `@Dev Assistant Agent start-day` or other commands documented above.

## Notes
- The agent stores data in a local folder: `.dev_assistant_data/` (REMINDERS, TIMESHEET, SCHEDULE)
- A styled HTML briefing `DEV_BRIEFING.html` will be created in your repo root when you run `start-day`.
- `DEV_QA_REPORT.md` contains a markdown dump of QA command outputs.

## Extending
- Hook the `runAssistant` function to your preferred LLM to enable smart summaries and scheduling suggestions.
- Add Slack/Discord webhooks to push reminders or daily briefings.
- Replace `npm` commands with your project's test/lint commands where needed.
