# SE Manager Hub — project notes for Claude

## Run

```bash
py app.py
```

Use `py`, not `python` (resolves to the Windows Store alias here).

## Architecture rules

- SQLite via thread-local connections (`db._get_con()`) — never add a
  `check_same_thread=False` workaround elsewhere.
- `db.conn()` is re-entrant: only the outermost scope commits, inner scopes
  take a SAVEPOINT. Don't remove the depth counter.
- All httpx clients to the LiteLLM proxy need `verify=False` (Okta's
  corporate proxy does SSL inspection).
- Model IDs live in `models.py` (`LITELLM_MODEL`, `BEDROCK_MODEL_ID`) — never
  hardcode a model string elsewhere. The two are not interchangeable
  (different id formats).
- SFDC stage strings live in `constants.py` (`STAGE_CLOSED_WON`,
  `PRESALES_TECH_WIN`, `FORECAST_RISK`) — import, never re-type. Same rule
  for `attribution.py`'s SE precedence and `sheet_parse.py`'s grouped-sheet
  parsing: one copy, imported.
- Slack sync must use a user token, not a bot token (`search.messages` is
  user-token-only).
- Jordan Taylor (and any departed rep) is never presented as an
  active/current direct report — historical deals stay visible regardless.
  The Team page active/inactive flag governs "current team," not deal
  visibility.

## Context economy

Never `cat`/`Read` a full CSV/JSON data file — including
`_mcp_payload_<kind>.json` temp payloads or exported sheet/Slack data. Use
`head -20`, `wc -l`, or `jq` instead.

`mcp_ingest.py` prints one line of sync-count JSON only. Never print or
paste raw row/payload data into a chat response.

## MCP-assisted sync (no credentials needed)

`sheets_sync.py`/`slack_sync.py` each have two entry points: credential-based
(unused — no service account or Slack App is set up) and data-based
(`sync_deals_from_values`, `sync_slack_notes_from_matches`) — the **primary**
path.

Sync flow:
1. Fetch the sheet grid / Slack search results via connected MCP tools.
2. Write a temp JSON payload (shape per `mcp_ingest.py`'s docstring) to
   `_mcp_payload_<kind>.json` (gitignored).
3. Run `py mcp_ingest.py deals|closed_deals|tech_forecast|slack <file>` (from
   a Bash tool without venv activation, use `venv/Scripts/python.exe`, not
   `py`).
4. Delete the temp file.

Result keys: the three sheet syncs return `synced`/`unchanged`/`deleted`/
`overrides_carried`/`unparsed_amounts` (`deals` has no fingerprint, so
`unchanged` is always 0 and every row counts as `synced`; `closed_deals`
omits `overrides_carried`). Report `unparsed_amounts` if non-zero — money
silently dropped. Slack returns `synced`/`new`/`updated`/`unchanged`.

Shrink guard: a sync aborts (`RuntimeError`) if the payload has >20% fewer
rows than stored (`sheet_parse.guard_row_shrink`/`MIN_ROW_RETENTION_RATIO`).
Re-fetch wider first. Only pass `--allow-shrink` (`allow_shrink=True`) when
the sheet genuinely shrank.

Header mismatch: `sheet_parse.map_header` raises and names the missing
columns rather than returning `{"synced": 0}` — means the tab/range is
wrong.

Row keys: Salesforce opportunity ID (`oid:` prefix) or a composite built
from the parsed ISO date (`sheet_parse.build_sheet_key`) — never a raw date
string. Overrides carry across a re-key via
`sheet_parse.match_rekeyed_rows` (`overrides_carried`).

New rep names discovered in the sheet are inserted `active = 0` (pending
review), never active.

Current sheet layout (confirm live via `get_spreadsheet_info` by gid before
every sync — tabs get renamed without warning):
- `deals`: Team Tracking Sheet, tab "Lead SE Pipeline SFDC" (gid `0`).
- `closed_deals`: standalone spreadsheet
  `12r7Y6BBtcowuyTnU_U6gUTTsn14SF3Ej-qcsweQA9OY`, tab "Tech wins and losses"
  (gid `0`; `tech_win` set when Presales Stage = `'6 - Technical Win'`).
  Flat rows, both Won/Lost. "Manager"/"Opportunity Owner" are constant, not
  usable as `rep_name` — every row is "Unassigned" (`se_rep_id = NULL`).
- `tech_forecast_deals`: standalone spreadsheet
  `1g3KNpgKR-d_6InGgaP5dg6u1DPFCrph1hM1STI7mjrA`, tab "Canada SE Tech
  Forecast current and next q" (gid `396663916`; auto-refreshes every 24h).
  "Lead Sales Engineer" present; "Deal Forecast Status" absent
  (`forecast_status` always NULL). Presales Stage/POC are flat per-deal
  columns (POC cells hold "TRUE"/"FALSE" strings).

`google_drive-get_drive_file_content` only returns the default/first sheet —
use `mcp__google__google_workspace-*` (`get_spreadsheet_info` +
`read_sheet_values` with an explicit `TabName!A1:Z1000` range) to target a
specific tab.

Rule: every `closed_deals` dollar query filters `constants.STAGE_CLOSED_WON`
— import, don't re-type. `/api/closed-deals/summary` additionally filters
`se_rep_id IS NOT NULL`; reports `closed_won`/`closed_won_pct` alongside
`tech_win_pct` (denominator = closed deals with an assigned SE).
`reviews.py` splits Closed-WON/Closed-LOST in the LLM context — lost deals
stay visible as SE evidence, never reach the revenue line.

Rule: SE attribution for `tech_forecast_deals` comes from `attribution.py`
— `EFFECTIVE_SE_ID_SQL` (`LEAD_SE_ID_SQL`/`ATTRIBUTED_SE_ID_SQL` to show
which step resolved a deal), `effective_se_id(row)` in Python. Precedence:
`assigned_se_rep_id` override > case-insensitive `lower(trim(lead_se_name))`
match > opportunity_name→`deals.se_rep_id` fallback. `db.py`'s
`idx_se_reps_name_norm` indexes the same `lower(trim(name))` expression —
keep both in sync or SQLite drops to a full scan. Name variants beyond
whitespace are deliberately NOT matched — unmatched surfaces as
`lead_se_unmatched` ("SE not on roster: <name>"), distinct from
`needs_lead_se` (sheet names nobody); render as different chips. Don't
re-write the COALESCE at a new call site — interpolate the constant.

`tech_forecast_sync.py` tags rows where Opportunity Owner: Manager is Greg
Rainbird (different sales org) via `_OTHER_ORG_MANAGER_TAGS` (manager →
`(product, segment)` map) rather than dropping them. `product`/`segment`
are re-derived every sync and aren't part of the row fingerprint — tagging
never triggers spurious staleness.

Staleness is snapshot-diff, not date-parsed: each sync compares incoming
Pre-Sales Next Steps text against the previous sync's stored value, sets
`notes_stale` if unchanged. Must be checked on both sides of the fingerprint
gate in `load_rows` (an untouched deal matches its fingerprint and skips the
upsert). `notes_last_changed_at` stamps when the text last moved (drives
"Stale 3 weeks" vs "Stale 2+ months" wording); NULL for rows synced before
the column existed → "No update this week".

The three notes columns (Pre-Sales Notes, SE Manager Notes, Pre-Sales Next
Steps) hold dated logs, newest first. `read_sheet_values` truncates any cell
at ~300 chars, keeping the newest entry — accepted tradeoff, no workaround
needed.

For Slack, resolve `se_rep_id` from `se_reps` (by `slack_user_id` or name)
via `GET /api/reps` — don't guess it.

Slack search queries must use literal `<`/`>` around mentions
(`from:<@U09TPQER3AN>`) — HTML-escaped entities (`&lt;@U...&gt;`) silently
return zero results. Pagination caps ~20 results/page (`pagination_info`).

The Team Tracking Sheet's grouped layout (`deals`) has group-header cells
like `Nic Da Silva (9)` and per-lead subtotal rows with the literal word
`Subtotal` in the Lead SE column — handled by `sheet_parse.strip_group_label`,
which returns three distinct signals (never collapse two into one):
- a real name/label → group boundary: resolve pending rows, set the fill.
- `""` (bare `-`) → "nobody assigned" boundary: reset fill, cascade
  downward. `sheets_sync.py` passes `unassigned="Unassigned"` instead so
  `-` forward-fills like a normal name.
- `None` (blank cell, or a bare `Subtotal`/`Total` marker) → not a boundary,
  inherit the current fill. Marker match is exact, never substring
  (substring drops "TotalEnergies"/"Total Rewards Platform").

Fresh Bash session (no venv activation): `py`/`python` resolve to the global
interpreter — use `venv/Scripts/python.exe <script>`. `sheets_sync.py`/
`slack_sync.py` import gspread/google-auth/slack_sdk only inside
credentialed functions, not at module scope — don't hoist to module scope.

## Fiscal quarters

Okta's FY starts Feb 1 (FY26 = Feb 2026–Jan 2027).
`tech_forecast_report.fiscal_quarter()` implements this
(`FY<start-year>-Q<n>`) for the Look Back grouping and
`/api/dashboard/tech-win-trend` (`build_tech_win_trend`). Separate from
`app.py`'s `current_quarter()` and `sheets_sync.py`'s `_quarter()` (plain
calendar quarters, open-pipeline filter) — don't unify without checking
caller needs.

`quarter_bucket_detailed()` reuses `fiscal_quarter()` to label a deal's
Technical Win date (fallback Close Date) as `current`/`next`/`overdue`/
`later`/`None` vs today's fiscal quarter — powers the Slack draft's
Current/Next split and Look Forward order. Older `quarter_bucket()` stays
for `app.py`'s own overdue refinement; new code uses `_detailed`.
`offset_quarter_key` (public) shifts a `(fy, q)` sort-key by N quarters;
`next_fiscal_quarter_label()` labels the following quarter.

`build_tech_win_trend()` dedupes a won deal appearing in both `closed_deals`
(`tech_win = 1`) and `tech_forecast_deals`. Reports `closed_lost_count`
(counts, contributes $0 to amount); undated rows sort last as an explicit
`"Undated"` bucket, not null-first.

`build_weekly_deltas(current_rows, prior_states)` is pure — caller passes
rows plus the previous snapshot's `deal_states_json`, avoiding a sync
landing mid-request. List builders (`build_needs_lead_se`,
`build_missing_notes`, `build_sfdc_updates`) take `limit`
(`DEFAULT_LIST_LIMIT = 25`).

Per Claude Leroux: the Slack draft's `build_discussion_question` and the
Actions page's `build_sfdc_updates`/`draft_sfdc_note` are deliberately
rule-based, not LLM (`LITELLM_API_KEY` isn't configured;
`litellm_configured: false`; review-drafting "Generate draft" returns 400).
Discussion-question priority: missing Pre-Sales Next Steps > `notes_stale`
> `forecast_status == "Forecasted Risk"` > per-`presales_stage` prompt.
`draft_sfdc_note` surfaces the newest dated note verbatim (pasted into SFDC
as-is). Revisit the LLM path if `LITELLM_API_KEY` gets configured (reuse
`reviews.py`'s `_make_client`).

## Frontend theming & charts

`UI_STANDARDS.md` is the source of truth for tokens/contrast
ratios/stage ramp/component patterns — no hex code duplicated in CLAUDE.md.
Enforced by `tests/test_ui_contrast.py` (parses `style.css`).

- Status hues (`--green`/`--amber`/`--red`/`--purple`/`--teal`/`--blue`/
  `--text-muted`) must be declared in both `:root` and `body.light-mode`
  with different values — add new colors to both plus the test's
  `_SEMANTIC` list. Blue text = `--blue` only; `--okta-blue`/`--okta-blue-lt`
  are grounds/borders only, never text (enforced by `test_ui_contrast.py`).
- Per-theme tokens need two *different* values, not just two declarations —
  `_MUST_DIFFER` asserts this for every ground-sensitive token. Remove a
  token from that list only if it deliberately wants one shared value.
- A ground carrying text is contrast-checked against that text; brand
  chrome is exempt only when nothing is read on top of it. Button grounds
  use their own pair (`--btn-primary-bg`/`--btn-primary-bg-hover`), not
  `--okta-blue`. Hover/`:active` darken, never lighten; `:active` names its
  own ground.
- Gradients under text are checked at every stop
  (`test_every_stop_of_a_gradient_carrying_text_clears_aa`), not just the
  middle; `_GRADIENT_TEXT_SELECTORS` must still match something. Logotype
  text is WCAG-exempt — documented in `UI_STANDARDS.md`, don't "correct" it.
- Light mode surfaces (`--bg-app`/`--bg-card`/`--bg-card-hover`/`--bg-input`/
  `--bg-tag`) must not collapse to the same value.

Also: presales stage chart fills step along one hue with "Untagged" as
recessive neutral; legend/tooltip text uses theme ink, never the series
color; money columns are `numeric: true`; deal flags carry a severity, not
identical ambers; `notes_stale` is a SQLite integer — guard with `!!` in
JSX.

## Git workflow

Keep `origin/main` up to date. Commit and push after any meaningful change,
unprompted.

## Sub-agents & delegation

### Sync, upload & bulk-file work

Standing rule: delegate to the matching subagent below, never run the
fetch → payload → ingest flow inline — every session, unprompted.

| Agent | File | Trigger |
|---|---|---|
| `tech-forecast-sync` | `.claude/agents/tech-forecast-sync.md` | "sync tech forecast", "refresh tech forecast" |
| `deals-sync` | `.claude/agents/deals-sync.md` | "sync deals", "refresh pipeline" |
| `closed-deals-sync` | `.claude/agents/closed-deals-sync.md` | "sync closed deals", "refresh closed deals" |
| `slack-sync` | `.claude/agents/slack-sync.md` | "sync Slack", "refresh Slack notes" |
| `calendar-sync` | `.claude/agents/calendar-sync.md` | "sync calendar", "refresh Win Labs", "sync hiring interviews from calendar" |
| `hiring-slack-sync` | `.claude/agents/hiring-slack-sync.md` | "sync hiring Slack", "refresh recruiting notes", "sync Cara's DMs" |

Each agent: confirm live tab name/gid (sheet kinds), fetch, write temp JSON,
run `mcp_ingest.py` via `venv/Scripts/python.exe`, delete temp file, report
result. Tab gids are stable across renames. `calendar-sync`/
`hiring-slack-sync` have MCP-assisted as their only path (no credentials
configured for Calendar/recruiting-DM access).

Agents report a brief summary only — counts/errors, never raw payload or
row-level data.

`/sync-se-hub` skill (`.claude/skills/sync-se-hub/SKILL.md`) dispatches all
six agents in parallel (or a named subset).

### General project work (everything else)

Standing rule: delegate non-trivial work (features, bug fixes, refactors,
UI changes, research, docs) to the built-in `general-purpose` Agent,
unprompted, every session — it auto-loads this CLAUDE.md too, inheriting the
reporting rule and `progress.md` protocol. Exception: trivial spot-checks/
single-line reads can stay inline. Same brief-summary-only reporting bar.
Populate `progress.md` for multi-step tasks as work progresses, not just at
the end.

## Docs

Update README.md after any non-trivial feature change. Work in small chunks
with a visible task list.

## progress.md — surviving context compaction

For multi-step/multi-session tasks, maintain `progress.md` in the project
root: **Completed**, **Next steps**, **Key IDs** (paths, gids, opportunity
IDs, PR/branch names). Update after each meaningful step. After a
compaction event, read `progress.md` first before re-running any
investigation. Delete/clear it once the task it tracks is done.

## Key files

| File | Purpose |
|---|---|
| `app.py` | Flask routes — JSON error handler (`LOG_LEVEL` env sets log level; exception detail goes to the log, never the browser), bounded/validated query params, 400/404 on the assign routes |
| `db.py` | SQLite schema + thread-local connections; query indexes; `utc_now_iso()` (use it for any column whose schema default is UTC `datetime('now')` — `datetime.now()` writes local time); `prune_snapshots()`; `schema_version`-gated one-time cleanups. Schema includes `calendar_events` (`UNIQUE(category, event_id)`) and `recruiting_notes` (`UNIQUE(message_ts, channel_id)`), both additive |
| `constants.py` | Canonical SFDC/sheet literals: `STAGE_CLOSED_WON`, `PRESALES_TECH_WIN`, `FORECAST_RISK` — import, never re-type |
| `attribution.py` | The single copy of the three-step SE precedence: `EFFECTIVE_SE_ID_SQL`, `LEAD_SE_ID_SQL`, `ATTRIBUTED_SE_ID_SQL`, `effective_se_id(row)` |
| `sheet_parse.py` | Shared grouped-sheet parsing/loading for the three sheet syncs: `parse_amount`, `parse_date`, `strip_group_label`, `is_marker_cell`, `map_header`, `build_sheet_key`, `row_fingerprint`, `match_rekeyed_rows`, `guard_row_shrink`, `delete_keys`, `write_setting`. No db/Flask/gspread imports |
| `sheets_sync.py` | Google Sheets "Lead SE Pipeline SFDC" tab → `deals` table |
| `closed_deals_sync.py` | Standalone Google Sheet "Tech wins and losses" tab (closed-deal export, Won and Lost, technical-win flag) → `closed_deals` table |
| `tech_forecast_sync.py` | Standalone Google Sheet "Canada SE Tech Forecast current and next q" tab (Lead SE present, Deal Forecast Status absent, Presales Stage flat per-deal, POC flat boolean) → `tech_forecast_deals` table; also captures the daily snapshot for week-over-week deltas |
| `tech_forecast_report.py` | Pure aggregation/report logic for the Technical Forecast page + Slack preread (bucket totals, key metrics, top deals w/ fiscal-quarter bucket + heuristic discussion question, weekly deltas, needs-Lead-SE list, missing-notes list) and the Actions page's SFDC Updates card (`build_sfdc_updates`/`draft_sfdc_note`) — no Flask dependency, reused by `app.py` and `tech_forecast_sync.py` |
| `slack_sync.py` | Slack `search.messages` → `slack_notes` table |
| `calendar_sync.py` | MCP-assisted only — loads already-classified Google Calendar events (`win_lab`/`hiring_interview`/`customer_meeting`, classified by the `calendar-sync` agent) → `calendar_events` table |
| `recruiting_sync.py` | MCP-assisted only — loads Slack DM search matches with recruiter Cara McArthy → `recruiting_notes` table (no `se_rep_id`, she isn't an SE report) |
| `mcp_ingest.py` | CLI bridge — loads MCP-fetched JSON into the DB, no credentials needed |
| `seed_arr_targets.py` | One-off: sets `se_reps.arr_target` by name (FY26 H2: Sean/Rishika $2.5M, Valentin/Nic $1.5M) |
| `models.py` | Canonical model identifiers — `LITELLM_MODEL`, `BEDROCK_MODEL_ID`; the only place a model string is written |
| `bedrock_agent.py` | AWS Bedrock Converse tool-use loop computing SE metrics into `agent_metrics` (proof-of-concept; not imported by `app.py` yet). Auth via the existing Okta SSO → IAM Identity Center federation |
| `reviews.py` | LiteLLM-backed review drafting — the LLM context splits Closed-WON from Closed-LOST so lost deals stay visible as SE evidence but never reach the revenue line |
| `top_items.py` | Top Items weekly summary — pure scaffold/persistence helpers, no Flask dependency (`DEFAULT_WINS_LIMIT = 25`). Auto-fills Technical Wins (`closed_deals`), Win Labs and Hiring/Customer Meetings (`calendar_events`, `recruiting_notes`) over the same 7-day lookback; Canadian Public Sector stays a manual placeholder |
| `UI_STANDARDS.md` | Frontend design system — tokens with measured contrast, stage ramp, component patterns. Values live here; CLAUDE.md carries the rules |
| `tests/` | pytest suite — run with `python3 -m pytest` (`venv/Scripts/python.exe -m pytest` on the user's machine) |
| `frontend/` | React (Vite) frontend — `src/api.js` (fetch helpers), `src/App.jsx` (shell/router), `src/pages/`, `src/components/`, `src/style.css` (ported Okta dark theme). `npm run build` in `frontend/` produces `frontend/dist`, which is committed and served by Flask at `/` (see `app.py`'s `static_folder`) |

## Not built yet

Gong integration — user is wiring this up themselves.
