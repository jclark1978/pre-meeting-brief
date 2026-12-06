# Pre-Meeting Brief (FortiAgent skill)

Read-only pre-meeting briefs from Outlook and Salesforce, published as a FortiAgent artifact. Covers a day, a week, or one meeting (including the "Get pre-meeting brief" button in the MyCal artifact).

## Layout
- `pre-meeting-brief/` is the skill folder that gets packaged and imported into FortiAgent.
  - `SKILL.md`, `setup-and-maintenance.md`: instructions.
  - `fill-brief.js`: filler and pre-flight helper (`--prep`, `--save-config`, `--check`).
  - `meeting-brief-template.html`: the page template.

## How the cache works
At run time the agent keeps `fill-brief.js` and the template in `~/.fortiagent/skill-cache/pre-meeting-brief/`. Pre-flight is a one-line `node -e` bootstrap in SKILL.md that:
1. Checks the cached `fill-brief.js` against a sha256 pinned in SKILL.md; downloads it from this repo's release branch with `curl` when it does not match.
2. Runs `fill-brief.js --prep`, which does the same for the template (sha256 pinned in the filler), creates an empty `brief-config.json` on first run, and prints the config and current time.

Works on macOS and Windows (no bash-only commands; `curl` ships with both). Files are never accepted without a matching hash.

## Releasing a new version
1. Change files under `pre-meeting-brief/`.
2. If the template changed: bump its marker and `TEMPLATE_VERSION`, put its sha256 in `TEMPLATE_SHA256` in `fill-brief.js`.
3. Set `RELEASE_BASE` in `fill-brief.js` and the branch name in `SKILL.md` and `setup-and-maintenance.md` to the new `fortiagent-v<version>`.
4. Put the new `fill-brief.js` sha256 in the SKILL.md pre-flight command (`H='...'`). Do this last; any filler edit changes it.
5. Push `main`, then push the new `fortiagent-v<version>` branch. Never change a released branch (it would break the pinned hashes for anyone on that version).
6. Do not request raw URLs before the push; raw.githubusercontent.com caches misses for several minutes.
7. Package: `COPYFILE_DISABLE=1 tar --exclude='._*' -czf pre-meeting-brief-v<version>.tgz pre-meeting-brief`.
