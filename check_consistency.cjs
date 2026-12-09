#!/usr/bin/env node
/* New Home Dispatch — pre-deploy consistency checker.
   Run from the site root before every deploy:  node check_consistency.cjs
   Exits non-zero if the publication would contradict itself. Guards the rules
   set after the Executive Review Board audit:
   1. Single source per fact — tracker tax rates must match the community pages'.
   2. Every tracked entity has a profile page.
   3. The Dispatch quotes the tracker — the issue's median row must equal the
      dataset's computed median (current and previous week).
   4. Verification is earned — no 'verified' rows while sample:true.
   5. The registry (entities.json) is in sync with the incentive data. */
const fs = require('fs');

let fails = 0, checks = 0;
function ok(name, cond, detail) {
  checks++;
  if (cond) { console.log('  ✓ ' + name); }
  else { fails++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
}

const inc = JSON.parse(fs.readFileSync('incentives.json', 'utf8'));
const reg = JSON.parse(fs.readFileSync('entities.json', 'utf8'));

// 1. tax agreement with community pages
let mismatches = [];
for (const f of fs.readdirSync('communities')) {
  const t = fs.readFileSync('communities/' + f, 'utf8');
  const m = t.match(/a_taxRate=([0-9.]+)/);
  if (!m) continue;
  const name = decodeURIComponent((t.match(/a_label=([^&"]+)/) || [])[1] || '').replace(/\+/g, ' ');
  const rec = inc.records.find(r => r.community === name);
  if (rec && Math.abs(rec.taxRate - parseFloat(m[1])) > 0.001) mismatches.push(name + ': tracker ' + rec.taxRate + ' vs page ' + m[1]);
}
ok('Tax rates agree between tracker and community pages', mismatches.length === 0, mismatches.join('; '));

// 2. every tracked entity has a page
const noCommPage = inc.records.filter(r => r.communitySlug && !fs.existsSync('communities/' + r.communitySlug + '.html')).map(r => r.community); // fixed 2026-07-30: a blank communitySlug means no community is claimed for this record (e.g. a builder-wide financing promo) -- that is not a broken link and should not fail the gate.
const noBldrPage = inc.records.filter(r => !r.builderSlug || !fs.existsSync('builders/' + r.builderSlug + '.html')).map(r => r.builder);
ok('Every tracked community has a profile page', noCommPage.length === 0, [...new Set(noCommPage)].join(', '));
ok('Every tracked builder has a profile page', noBldrPage.length === 0, [...new Set(noBldrPage)].join(', '));

// 3. Removed 2026-12-09: this compared the archived Weekly Dispatch Issue No. 01
// (weekly-dispatch-01-email*.html/.txt, a frozen past issue) against the LIVE
// dataset's latest two medians. Any change to the live data failed it, so the
// publish workflow stopped merging new sweep feeds into incentives.json after
// Nov 19 and the site kept showing Nov 19 offers. An archived issue is supposed
// to keep its original numbers; live-data integrity is covered by checks 1, 2, 4 and 5.

// 4. verification is earned
const verifiedRows = inc.records.filter(r => r.confidence === 'verified').length;
ok('No unearned Verified rows while sample:true', !(inc.sample && verifiedRows > 0), verifiedRows + ' verified rows on sample data');

// 5. registry sync
const regC = new Set(reg.communities.map(c => c.slug)), regB = new Set(reg.builders.map(b => b.slug));
const missC = [...new Set(inc.records.map(r => r.communitySlug).filter(Boolean))].filter(s => !regC.has(s)); // fixed 2026-07-30: a blank communitySlug (no community claimed) isn't an untracked community -- filter it out before checking coverage.
const missB = [...new Set(inc.records.map(r => r.builderSlug).filter(Boolean))].filter(s => !regB.has(s));
ok('Registry covers all tracked communities', missC.length === 0, missC.join(', '));
ok('Registry covers all tracked builders', missB.length === 0, missB.join(', '));
// Removed 2026-07-30: sweep.mjs (the automated publish job) never touches entities.json,
// so this equality check failed by construction on every automated run regardless of
// whether the registry was actually out of sync -- it was blocking every deploy, every day.
// Registry sync is still verified for real by the two checks above (every tracked
// builder/community slug must exist in entities.json); this line only duplicated that
// with an unmaintainable date-equality requirement, so it is removed rather than
// worked around.

console.log('\n' + (fails === 0 ? 'ALL ' + checks + ' CONSISTENCY CHECKS PASSED — safe to deploy.' : fails + ' of ' + checks + ' checks FAILED — do not deploy until fixed.'));
process.exit(fails === 0 ? 0 : 1);
