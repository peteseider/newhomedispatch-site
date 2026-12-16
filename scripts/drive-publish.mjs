// scripts/drive-publish.mjs
//
// No-Chrome daily publish bridge (added 2026-12-15).
//
// The daily sweep (a Claude scheduled task) cannot push to this repo, and the
// old bridge needed Pete's Chrome open every morning. Instead, the sweep drops
// three files into a Google Drive folder that is shared "anyone with the link"
// (read only). This script, run by .github/workflows/drive-publish.yml on a
// schedule, lists that folder, picks up today's files, validates them, and
// writes them to the paths the site and the email functions already read:
//
//   nhd-feed-<DATE>.json        -> reporting/incentive-sweep/publishable-latest.json
//   nhd-buyer-news-<DATE>.json  -> reporting/buyer-news.json   (live schema)
//   nhd-hot-sheet-<DATE>.html   -> team/hot-sheet-digest.html
//
// <DATE> is today's date in America/Chicago. Nothing older is ever published.
// Exit codes: 0 = published or nothing to do; 2 = validation failed (job fails
// so GitHub emails the repo owner).

import fs from 'node:fs';

const FOLDER_ID = process.env.NHD_DRIVE_FOLDER_ID || '1uuL7N4WGfOXTqSNSqo8VtHalvKTn9PzM';
const OUT = process.env.GITHUB_OUTPUT;

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function setOutput(k, v) { if (OUT) fs.appendFileSync(OUT, `${k}=${v}\n`); console.log(`${k}=${v}`); }
function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'nhd-drive-publish' } });
      if (r.ok) return await r.text();
      console.log(`GET ${url} -> HTTP ${r.status}`);
    } catch (e) { console.log(`GET ${url} -> ${e.message}`); }
    await new Promise(res => setTimeout(res, 3000));
  }
  throw new Error('fetch failed: ' + url);
}

async function listFolder() {
  const html = await get(`https://drive.google.com/embeddedfolderview?id=${FOLDER_ID}`);
  const files = {};
  const re = /id="entry-([A-Za-z0-9_-]{20,})"[\s\S]*?class="flip-entry-title">([^<]+)</g;
  let m;
  while ((m = re.exec(html))) files[m[2].trim()] = m[1];
  return files;
}

async function download(id) {
  return get(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
}

const DATE = today();
setOutput('date', DATE);

const live = readJson('reporting/incentive-sweep/publishable-latest.json');
const digestNow = fs.existsSync('team/hot-sheet-digest.html') ? fs.readFileSync('team/hot-sheet-digest.html', 'utf8') : '';
const digestTitleNow = (digestNow.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
if (live && live.asOf === DATE && digestTitleNow.includes(DATE)) {
  console.log(`Site already has ${DATE}. Nothing to do.`);
  setOutput('changed', 'false');
  process.exit(0);
}

const files = await listFolder();
console.log(`Folder lists ${Object.keys(files).length} files.`);
const want = {
  feed: `nhd-feed-${DATE}.json`,
  news: `nhd-buyer-news-${DATE}.json`,
  sheet: `nhd-hot-sheet-${DATE}.html`,
};
if (!files[want.feed] || !files[want.sheet]) {
  console.log(`Today's files not in the queue yet (need ${want.feed} and ${want.sheet}).`);
  setOutput('changed', 'false');
  process.exit(0);
}

const errors = [];

// 1. Feed (byte-exact, validated)
const feedText = await download(files[want.feed]);
let feed;
try { feed = JSON.parse(feedText); } catch { errors.push('feed is not valid JSON'); }
if (feed) {
  if (feed.schema !== 'nhd-publishable-incentives-v2') errors.push(`feed schema is ${feed.schema}`);
  if (feed.asOf !== DATE) errors.push(`feed asOf is ${feed.asOf}, expected ${DATE}`);
  if (!Array.isArray(feed.incentives)) errors.push('feed.incentives missing');
}

// 2. Hot sheet (full HTML doc with today's title)
const sheet = await download(files[want.sheet]);
const title = (sheet.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
if (!/^\s*<!doctype html/i.test(sheet)) errors.push('hot sheet is not a full HTML document');
if (!title.includes(DATE)) errors.push(`hot sheet title "${title}" does not contain ${DATE}`);
if (sheet.length < 2000) errors.push('hot sheet is suspiciously short');

// 3. Buyer news (optional; converted to the live schema)
let newsOut = null;
if (files[want.news]) {
  try {
    const src = JSON.parse(await download(files[want.news]));
    const primary = { ...(src.primary || {}) };
    delete primary.statusNote;
    if (typeof primary.geography === 'string') primary.geography = [primary.geography];
    const cur = readJson('reporting/buyer-news.json');
    if (cur && cur.primary && cur.primary.headline === primary.headline && String(primary.confidence || '').length < 20 && cur.primary.confidence) {
      primary.confidence = cur.primary.confidence; // keep the descriptive confidence text already live for this story
    }
    if (!primary.headline || !primary.sourceUrl) throw new Error('primary story missing headline or sourceUrl');
    newsOut = { updated: DATE, sectionTitle: 'What changed beyond the sales office', primary, secondary: Array.isArray(src.secondary) ? src.secondary : [] };
  } catch (e) { errors.push('buyer news: ' + e.message); }
} else {
  console.log('No buyer-news file today; leaving reporting/buyer-news.json as is.');
}

if (errors.length) {
  console.error('VALIDATION FAILED, nothing published:\n - ' + errors.join('\n - '));
  setOutput('changed', 'false');
  process.exit(2);
}

fs.writeFileSync('reporting/incentive-sweep/publishable-latest.json', feedText);
fs.writeFileSync('team/hot-sheet-digest.html', sheet);
if (newsOut) fs.writeFileSync('reporting/buyer-news.json', JSON.stringify(newsOut, null, 2) + '\n');
console.log(`Staged ${DATE}: ${feed.incentives.length} dollar incentives, ${(feed.rateOffers || []).length} rate offers, ${(feed.promos || []).length} promos.`);
setOutput('changed', 'true');
