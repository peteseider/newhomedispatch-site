# New Home Dispatch — Standing Operating Directives

_Last updated: 2026-12-16. This file lives in the repo root so every
chat, agent, and future session can find the current operating truth. Update it
whenever cadence, architecture, or standing rules change._

## Publication model (CURRENT as of 2026-12-16; supersedes the 2026-07-23 model)
- **Daily Hot Sheet**: one real verification every morning, one email every
  morning (MailerLite group "Daily Hot Sheet"). The five-minute read.
- **Incentive Tracker**: data refreshes once a day, from the same morning
  verification. No separate Monday issue. The Movement Log shows every change.
- **Weekly Dispatch**: Friday only. The only other email.
- There is no Monday email and no Monday issue. Do not add one back.
- Honesty rule: a page may say "verified" only for a date the sweep actually
  checked builder sites. Re-stamping a timestamp without new verification is not
  allowed, which is why the old four-times-a-day cron slots were removed.

## Single-source schedule (IMPORTANT for future edits)
Cadence badges across ALL pages are injected at load by **nav.js** (bottom
section, `SCHEDULE` constant). To change the publication schedule sitewide,
**edit that one constant** and never hand-edit badges across pages again.

## Automation architecture (current, 2026-12-16)
1. A Claude scheduled task runs the daily sweep (~6:00 AM CT) and uploads three
   files (feed, buyer news, Hot Sheet) to the Drive folder "NHD Site Publish
   Queue". No browser or computer needs to be on.
2. `.github/workflows/drive-publish.yml` polls that folder every 10 minutes from
   ~5:00 to ~8:00 AM CT, validates, runs the incentive merge and index refresh
   behind `check_consistency.cjs`, and makes ONE commit. It then dispatches
   `derive-metrics.yml` and `social-render.yml` once. Idempotent: a no-op once
   the site has today's date.
3. Netlify deploys main. Every production deploy costs Netlify credits (15 each
   on the Pro plan, 3,000 credits a month), so the morning chain is designed to
   produce one data deploy plus one social-card deploy. Use `[skip netlify]` in
   the commit message for repo-only changes (workflows, scripts, docs).
4. Netlify scheduled functions send the Hot Sheet (12:30 UTC, retry 13:30 UTC)
   and the Friday Weekly Dispatch. Each skips unless the live Hot Sheet title
   date equals today in Central time.
5. `incentive-sweep.yml` is manual-only. `quant-sensors.yml` runs once daily.
- The GitHub WEB flow (upload page / web editor) is the way to ship changes from
  the authoring sandbox, which cannot push.

## Brand rules — NON-NEGOTIABLE
- Logo is fixed. Never redesign the wordmark. assets/wordmark-light.png on dark,
  wordmark-dark.png on light. Tagline: "Look Closer." (tagline-light.png on dark).
- NEVER use em/en dashes in buyer-facing copy. Periods, commas, middots. "0 to 100".
- Every sheet orients the reader: what this is, how to read it, why come back.

## Standing directives — every run
1. Social ships with every publish; rotate the 5-card pool (Read, Move, Score
   Explained, One Point/rate, Illusion of a Deal); never overshare one layout.
2. Expand coverage every run: more builders, communities, offers, sources, so the
   index and Movement Log accumulate real moving data points.
3. Education themes: read the rate not the teaser (builder 1.99/2.99 are step
   buydowns or ARMs, verify the term in writing); the incentive is not the
   savings, the delivered price is; ~1% rate ≈ ~10% buying power.
4. Builder claims are not facts. Verify on primary sources before publishing.

## Highest-value next work (in order)
1. **Coverage expansion**: each daily feed flags unmatched builders and
   communities in `reporting/incentive-sweep/new-page-candidates.json`. Build
   profiles for those so tracked offers can join the index.
2. Keep Netlify credit use under the monthly allowance (see item 3 above).
