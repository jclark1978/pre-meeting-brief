# Pre-Meeting Brief: setup and maintenance (v2.4.0)

Load this file only when SKILL.md sends you here. Each section stands alone; follow only the section you were sent to.

## Cache repair
Use when pre-flight printed `PREP FAILED` or `CHECK FAILED`. Pre-flight already tried to download the pinned files from GitHub and check their sha256, so do not retry it, do not load `fill-brief.js` or `meeting-brief-template.html` through the skill tool, do not search the disk for them, and do not write or edit them by hand. Never call an artifact tool, write placeholder content or run a no-op command here.

Read the reason on the failing line:
- `curl` not found, a timeout, `Could not resolve host`, or an HTTP error: GitHub could not be reached from this computer.
- `sha256 mismatch`: GitHub served a file that is not the one this skill version expects (the release branch changed, or something in the network rewrote it).
- `TEMPLATE-...` after a successful download: the cached template could not be written.

Then stop. Publish nothing and send this, with the reason in one line:
"The pre-meeting brief could not update its cached files (<reason>). Download these two files and save them in the `.fortiagent/skill-cache/pre-meeting-brief` folder in your home folder, then run the brief again:"
followed by these two links:
- https://raw.githubusercontent.com/jclark1978/pre-meeting-brief/fortiagent-v2.4.0/pre-meeting-brief/fill-brief.js
- https://raw.githubusercontent.com/jclark1978/pre-meeting-brief/fortiagent-v2.4.0/pre-meeting-brief/meeting-brief-template.html

## Config migrations
Apply in the end-of-run config write; no need to mention them.
- scope "internal" means "all"; rewrite it as "all".
- Old key `next_step_field` (singular): run "Field discovery" below once and remove the old key.
- Old map value "skip" in `lost_reason_map`: rewrite it as "no-flag".

## Field discovery
Use when `next_step_fields` or `lost_reason_fields` is null. Run it in Wave A, in the same batch as the calendar calls.
- ONE small query (do not call `get_object_schema`; its output is thousands of lines and gets truncated):
  `SELECT QualifiedApiName, Label, DataType FROM FieldDefinition WHERE EntityDefinition.QualifiedApiName = 'Opportunity' AND (Label LIKE '%next step%' OR Label LIKE '%loss%' OR Label LIKE '%lost%' OR Label LIKE '%reason%' OR Label LIKE '%competitor%')`
  If the org rejects FieldDefinition, fall back to `get_object_schema` once and filter its fields with a one-line script instead of reading the output.
- `next_step_fields`: every next-step field that is NOT a history or read-only log field (exclude labels containing "History"). Keep all of them; account managers and SEs often use different ones. If none, use the standard `NextStep`.
- `lost_reason_fields`: picklist and text fields about loss or competitors. Exclude fields about winning ("Won").
- `lost_reason_primary`: the single picklist used for the map. Pick the field labeled exactly "Reason for Lost Opportunity" (or closest to it, not a "Secondary", "Renewal" or "SE" variant).
- `lost_reason_notes_field`: the long free-text loss notes field, if one exists.
- Save them. Never put an unverified field name in a query.

## Scheduler setup
Use when `brief-config.json` has no scheduler value and the run is attended. After the chat summary, call the `question` tool with the question "Do you want this brief delivered automatically?" and the options "Yes" and "No". Call it as the last action of the turn. Do not write the question in the reply. Only if the tool returns an error, ask it in chat.
- No: save `scheduler.on = false` and do not ask again unless the user says "turn on my meeting brief schedule" or similar.
- Yes: call the `question` tool once more with the question "When should it run?" and the options "Weekdays, 7:00 AM (today's meetings)", "Mondays, 7:00 AM (the whole week)", "Sunday evening, 6:00 PM (the coming week)"; free text accepted. Confirm in one line ("Got it: Mondays at 9:00 AM Eastern, covering the whole week."). Use the calendar's time zone.
  Create the job with `cron_create`: `schedule` `{kind: "cron", expr: "<M H * * days>", tz: "<time zone>"}`, `deliver: "here"`, and a `prompt` that names the window explicitly: "Run /pre-meeting-brief for today's meetings" for a daily schedule, or "Run /pre-meeting-brief for this week (Monday to Friday)" for a weekly one. Save the scheduler values.
  If the job result says the chat is not a deliverable channel, tell the user where results will appear.
- If the user gives no answer, leave the scheduler value null and ask again on the next attended run.

## Changing the schedule
Support at any time: "Change my meeting brief time to [time]", "Turn off/on my meeting brief", "Add/Remove [day] from my meeting brief schedule", "What's my meeting brief schedule?".
Apply with `cron_update` (or `cron_create` when turning it back on), update `brief-config.json`, report current status, time and days, and confirm every change in one line.

## Fallback without artifacts
Only when `create_artifact` is not available or returns an error twice, or the artifact write fails on the page itself:
- Give the HTML file path as a clickable inline link.
- On attended runs, call the `question` tool with the question "Open the brief in your browser?" and the options "Yes" and "No", as the last action of the turn. Do not write the question in the reply.
- Yes: open the file this run wrote from its absolute path, quoting the path: `open "<path>"` on macOS, `start "" "<path>"` on Windows, `xdg-open "<path>"` on Linux. The shell call asks for approval; if the user declines it, report that and give the path again. Only ever open a local file this skill wrote.
- No: stop.
