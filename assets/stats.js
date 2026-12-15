/* Anonymous counters, kept by Abacus (https://abacus.jasoncameron.dev), a free counting service.
 * Nothing personal is sent: just "add one to this counter". Each browser counts once:
 *   visitors     one per browser, ever (a flag in localStorage stops repeats)
 *   p-<game id>  one per browser per game, so it means "people who played this", not "plays"
 * Local test servers only read the numbers, so testing never inflates them.
 * stats.html lists every game's count, fewest players first.
 */
(function () {
  "use strict";
  var API = "https://abacus.jasoncameron.dev";
  var NS = "fgfa-q7m2xk";
  var FLAGS = "fgfa:counted";
  var local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === "file:";

  function flags() { try { return JSON.parse(localStorage.getItem(FLAGS)) || {}; } catch (e) { return {}; } }
  function setFlag(k) { try { var f = flags(); f[k] = 1; localStorage.setItem(FLAGS, JSON.stringify(f)); } catch (e) {} }

  // The counting service is free and sometimes down or slow; give up after a few seconds instead of hanging.
  function abacus(url) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl && setTimeout(function () { ctl.abort(); }, 7000);
    return fetch(url, ctl ? { signal: ctl.signal } : undefined).finally(function () { clearTimeout(t); });
  }

  // Adds one the first time this browser does something, otherwise just reads. Calls back with the number,
  // or with nothing if the service can't be reached (the visit is then counted on a later page load).
  function count(key, cb) {
    var first = !local && !flags()[key];
    abacus(API + (first ? "/hit/" : "/get/") + NS + "/" + key)
      .then(function (r) { if (r.status === 404) return { value: 0 }; if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { if (first) setFlag(key); if (cb && typeof d.value === "number") cb(d.value); })
      .catch(function () { if (cb) cb(null); });
  }
  function get(key) {
    return abacus(API + "/get/" + NS + "/" + key)
      .then(function (r) { if (r.status === 404) return { value: 0 }; if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { return d.value; });
  }
  function fmt(n) { return n.toLocaleString(); }

  // All counts at once: a copy the site's GitHub repo refreshes every 10 minutes or so (see .github/workflows/counts.yml),
  // so a page load is one request, not one per game.
  var SNAP = "https://raw.githubusercontent.com/JackEstrada/free-games-for-all/stats/counts.json", snapP = null;
  function snapshot() {
    if (snapP) return snapP;
    try { var c = JSON.parse(sessionStorage.getItem("fgfa:counts")); if (c && Date.now() - c.t < 10 * 60 * 1000) return (snapP = Promise.resolve(c.d)); } catch (e) {}
    snapP = fetch(SNAP, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { if (!d || typeof d.players !== "object") throw 0; try { sessionStorage.setItem("fgfa:counts", JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} return d; });
    snapP.catch(function () { snapP = null; });
    return snapP;
  }

  window.FGFAStats = {
    snapshot: snapshot,
    game: function (id, cb) { count("p-" + id, function (n) { if (n != null) cb(n); }); },
    get: get,
    fmt: fmt
  };

  // Footer line on the main page. The link to the play counts page always shows; the number comes live
  // from the counting service, or from the saved copy when the service is down.
  function boot() {
    var el = document.getElementById("visits");
    if (!el) return;
    var num = document.createElement("b"), label = document.createElement("span"), a = document.createElement("a");
    num.textContent = "…"; label.textContent = " visitors · ";
    a.href = "stats.html"; a.textContent = "Visitors and play counts";
    el.replaceChildren(num, label, a); el.hidden = false;
    function show(n, saved) { num.textContent = fmt(n); label.textContent = (n === 1 ? " visitor" : " visitors") + (saved ? " (saved count)" : " so far") + " · "; }
    count("visitors", function (n) {
      if (n != null) { show(n, false); return; }
      snapshot().then(function (d) { show(d.visitors || 0, true); }).catch(function () { num.textContent = "–"; });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
