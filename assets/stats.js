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

  // Adds one the first time this browser does something, otherwise just reads. Calls back with the number.
  function count(key, cb) {
    var first = !local && !flags()[key];
    fetch(API + (first ? "/hit/" : "/get/") + NS + "/" + key)
      .then(function (r) { if (r.status === 404) return { value: 0 }; if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { if (first) setFlag(key); if (cb && typeof d.value === "number") cb(d.value); })
      .catch(function () {});
  }
  function get(key) {
    return fetch(API + "/get/" + NS + "/" + key)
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
    game: function (id, cb) { count("p-" + id, cb); },
    get: get,
    fmt: fmt
  };

  function boot() {
    var el = document.getElementById("visits");
    if (!el) return;
    count("visitors", function (n) {
      el.replaceChildren();
      var b = document.createElement("b"); b.textContent = fmt(n);
      el.append(b, n === 1 ? " visitor so far · " : " visitors so far · ");
      var a = document.createElement("a"); a.href = "stats.html"; a.textContent = "See who plays what";
      el.append(a);
      el.hidden = false;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
