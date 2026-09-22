# Progress

## Completed (2026-09-17)
- **ARR toggle (Look Forward & Inspect only)**: deals ≥$150K shown by default per quarter bucket, deals <$150K behind a nested `<details>` disclosure ("Show N deals below $150K"). No changes to Macro View, Look Back, Wrap-Up & Risk, or Win Rate. No stat card or badge restored.
- **`deals` table fingerprint diffing**: `sheets_sync.py` now computes a per-row fingerprint and skips unchanged rows, matching `closed_deals_sync.py`/`tech_forecast_sync.py`. `db.py` migrated `deals.row_fingerprint` via the existing idempotent `_migrate()` pattern. `.claude/agents/deals-sync.md` notes updated to describe delta detection instead of "always synced."
- **Sheet split migration** (both closed-deals and tech-forecast moved off the old Team Tracking Sheet into standalone spreadsheets):
  - Tech Forecast: `1g3KNpgKR-d_6InGgaP5dg6u1DPFCrph1hM1STI7mjrA`, tab "Canada SE Tech Forecast current and next q", gid `396663916`.
  - Closed deals: `12r7Y6BBtcowuyTnU_U6gUTTsn14SF3Ej-qcsweQA9OY`, tab "Tech wins and losses", gid `0` (new gid, was `1875218606`).
  - Updated docstrings/agent `.md` files/README/CLAUDE.md to match. `deals` (open pipeline) tab is untouched — still lives on the Team Tracking Sheet at gid `0`.
- **"Lead Sales Engineer" confirmed genuinely back** on the Tech Forecast sheet as of 2026-09-17. `lead_se_name` and its mapping in `_HEADER_MAP`/`_GROUP_LEVELS`/`_FINGERPRINT_FIELDS` in `tech_forecast_sync.py` were never actually removed, so no sync-logic change was needed — only the stale "dropped entirely" language in CLAUDE.md/README.md was corrected. "Deal Forecast Status" remains absent from the live sheet and is still documented as such.
- **"POC" column wired into both sheets** — `poc INTEGER DEFAULT 0` added to `tech_forecast_deals` and `closed_deals` via `db.py`'s idempotent `_migrate()`, mapped as `"POC"` in both `tech_forecast_sync.py` and `closed_deals_sync.py`'s `_HEADER_MAP`, and included in both fingerprint field sets. Live cells hold literal strings `"TRUE"`/`"FALSE"`, parsed with the same `_parse_bool()` convention as the existing `deals.poc`/`closed_deals.tech_win` columns. No `app.py` changes needed — its endpoints serialize rows via generic `SELECT *` + `dict(sqlite3.Row)`, so the new column flows straight into the JSON API. Extended `test_db_schema.py`'s legacy-migration parametrize list to assert `poc` explicitly for both tables. Full suite: 466/466 passing.

## Flagged, not yet resolved
- **"Sync now" button** in `TechForecast.jsx` only copies a clipboard prompt for manual paste into a Claude Code chat — not a real automated/scheduled trigger. Worth confirming this matches user's expectation of "auto refresh" now that the sheets are split out.
- **POC card active/ongoing filter's Closed/Lost literal** (`frontend/src/pages/TechForecast/POCTracker.jsx`) now excludes `sales_stage === '11- Closed/Lost'`, matched off README.md's documented "Stage" column convention and the existing literal in `dealHelpers.jsx`'s `salesStageBadge` — but this disagrees with `"7 - Closed/Lost"` used throughout `tests/conftest.py` and other fixtures. Worth confirming against a live-synced `tech_forecast_deals`/`closed_deals` row once the next sheet sync runs, and reconciling or updating the stale test literal.
- **POC column "1"/"0" display** in the same card was a raw `String(d.poc)` render of the new integer column — now shows "Yes"/"No" instead. Flagging in case another POC-column consumer (if one gets added later) needs the same treatment.

## Next steps
- Ask user about the Lead SE column and POC column before making sync-script changes.
- Commit and push the current batch (ARR toggle + fingerprinting + sheet migration).
