/* site-fresh.js
 * One shared source for freshness stamps and coverage counts.
 * Every count and every "Last updated" stamp on the pages that load this file
 * comes from the same files the daily sweep writes:
 *   /reporting/sweep-latest.json  (run time, builders, offers, coverage)
 *   /incentives.json              (date the offer data was last verified)
 *   /reporting/pmms.json          (Freddie Mac weekly 30 yr fixed average)
 * Markup hooks:
 *   [data-nhd-count="builders|offers|communities"]  filled with the count
 *   [data-upd="sweep"]                              "Last updated" stamp for sweep data
 *   [data-upd="pmms"]                               "Last updated" stamp for the Freddie Mac rate
 *   #hero-swept                                     short date of the last completed sweep
 *   #snap-rate, #snap-rate-src, #snap-stamp         home page rate card and snapshot stamp
 * No tracking, no storage, no third party requests.
 */
(function () {
  var HOURS = 3600 * 1000;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function jget(u) {
    return fetch(u, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function fmtDate(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || '');
    if (!m) return null;
    return MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
  }

  function shortDate(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || '');
    if (!m) return null;
    return MON[+m[2] - 1] + ' ' + (+m[3]);
  }

  // Date part (YYYY-MM-DD) of an ISO timestamp as written (the sweep writes Central Time offsets).
  function ymdOf(iso) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(iso || '');
    return m ? m[1] : null;
  }

  /* The last COMPLETED sweep.
   * A run that republished the index but did not check builder sites
   * (detection.ran === false) is not a completed sweep, so in that case the
   * date the offer data was last verified (incentives.json "updated") is shown. */
  function lastSweep(sl, inc) {
    var out = { label: null, short: null, ms: null, timeKnown: true, notChecked: false, overdue: false, missing: false, ranLabel: null };
    var verified = inc && inc.updated ? String(inc.updated) : null;
    if (sl && sl.ranAt) {
      out.ranLabel = sl.ranAtLabel || null;
      var ran = Date.parse(sl.ranAt);
      var checked = !(sl.detection && sl.detection.ran === false);
      if (checked || !verified) {
        out.label = sl.ranAtLabel || fmtDate(ymdOf(sl.ranAt));
        out.short = shortDate(ymdOf(sl.ranAt));
        out.ms = isNaN(ran) ? null : ran;
        out.notChecked = !checked;
      } else {
        out.label = fmtDate(verified);
        out.short = shortDate(verified);
        out.ms = Date.parse(verified.slice(0, 10) + 'T12:00:00-06:00');
        out.timeKnown = false;
        out.notChecked = true;
      }
    } else if (verified) {
      out.label = fmtDate(verified);
      out.short = shortDate(verified);
      out.ms = Date.parse(verified.slice(0, 10) + 'T12:00:00-06:00');
      out.timeKnown = false;
    } else {
      out.missing = true;
      return out;
    }
    out.overdue = out.ms == null || isNaN(out.ms) || (Date.now() - out.ms) > 36 * HOURS;
    return out;
  }

  function sweepStamp(info) {
    if (!info || info.missing) return 'Last updated: unavailable. Figures shown may be out of date.';
    var s = 'Last updated: ' + info.label + (info.timeKnown ? '' : ' (date only)');
    if (info.overdue) s += '. Sweep overdue, showing the last successful run.';
    return s;
  }

  function pmmsInfo(pm) {
    if (!pm || !pm.asOf || !pm.rate) return { missing: true };
    var ms = Date.parse(String(pm.asOf).slice(0, 10) + 'T12:00:00-06:00');
    return { missing: false, rate: +pm.rate, label: fmtDate(pm.asOf), ms: ms, overdue: (Date.now() - ms) > 9 * 24 * HOURS };
  }

  function pmmsStamp(info) {
    if (!info || info.missing) return 'Last updated: unavailable. Rate not shown.';
    return 'Last updated: ' + info.label + ' (weekly release)' + (info.overdue ? '. Weekly update overdue, showing the last release.' : '');
  }

  function setAll(sel, text) {
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) els[i].textContent = text;
  }

  window.NHDFresh = { lastSweep: lastSweep, sweepStamp: sweepStamp, pmmsInfo: pmmsInfo, pmmsStamp: pmmsStamp, fmtDate: fmtDate };

  function run() {
    Promise.all([jget('/reporting/sweep-latest.json'), jget('/incentives.json'), jget('/reporting/pmms.json')]).then(function (r) {
      var sl = r[0], inc = r[1], pm = r[2];
      var info = lastSweep(sl, inc);
      var pi = pmmsInfo(pm);
      window.NHDFresh.info = info;
      window.NHDFresh.pmms = pi;

      // counts: one dataset (sweep-latest.json)
      var counts = {
        builders: sl && typeof sl.builders === 'number' ? sl.builders : null,
        offers: sl && typeof sl.offers === 'number' ? sl.offers : null,
        communities: sl && sl.coverage && typeof sl.coverage.communities === 'number' ? sl.coverage.communities : null
      };
      var cEls = document.querySelectorAll('[data-nhd-count]');
      for (var i = 0; i < cEls.length; i++) {
        var v = counts[cEls[i].getAttribute('data-nhd-count')];
        cEls[i].textContent = v == null ? 'n/a' : String(v);
      }

      // freshness stamps
      setAll('[data-upd="sweep"]', sweepStamp(info));
      setAll('[data-upd="pmms"]', pmmsStamp(pi));
      var hs = document.getElementById('hero-swept');
      if (hs) {
        hs.textContent = info.missing ? 'n/a' : info.short;
        hs.setAttribute('title', info.missing ? 'Sweep date unavailable' : sweepStamp(info));
      }
      var ss = document.getElementById('snap-stamp');
      if (ss) {
        ss.textContent = info.missing
          ? 'Sweep date unavailable. Figures shown may be out of date.'
          : (info.overdue ? 'Last successful sweep: ' + info.label + '. Sweep overdue, showing the last successful run.'
                          : 'From the sweep of ' + info.label + ' · every figure dated and sourced');
      }

      // Rate reality: Freddie Mac weekly average only
      var sr = document.getElementById('snap-rate');
      var sc = document.getElementById('snap-rate-src');
      if (sr) sr.textContent = pi.missing ? 'n/a' : pi.rate.toFixed(2) + '%';
      if (sc) sc.textContent = pi.missing ? 'Freddie Mac weekly average, unavailable' : 'Freddie Mac PMMS 30 yr fixed, week of ' + pi.label;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
