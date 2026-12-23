(function () {
  "use strict";

  var GAMES = window.CATALOG || [];
  var META = window.META || {};
  var byId = {};
  GAMES.forEach(function (g) { byId[g.id] = g; });

  // Order used by "Featured" sort and for today's pick. Anything not listed follows in catalog order.
  var FEATURED = [
    "retro-bowl", "slope", "doodle-rumors", "subway-surfers", "ovo", "henry-stickmin-fleeing-the-complex", "run-3", "cookie-clicker",
    "tunnel-rush", "temple-run-2", "fireboy-and-watergirl", "bloons-td-5", "drive-mad", "papas-pizzeria", "moto-x3m",
    "jetpack-joyride", "full-screen-mario", "bitlife", "happy-wheels", "basket-random", "choppy-orc", "stickman-hook",
    "monkey-mart", "big-tower-tiny-square", "drift-boss", "snow-rider-3d", "learn-to-fly-2", "learn-to-fly-3", "fruit-ninja", "rooftop-snipers",
    "paper-io-2", "age-of-war", "the-worlds-hardest-game", "super-mario-63", "2048", "celeste-classic", "idle-breakout",
    "gun-mayhem-2", "riddle-school", "duck-life-4", "super-smash-flash", "the-impossible-quiz", "bad-ice-cream",
    "tiny-fishing", "fancy-pants-adventure", "basketball-stars", "qwop", "level-devil", "portal-flash", "bloxorz",
    "dino", "little-alchemy", "red-ball-4", "motherload", "crossy-road", "just-one-boss", "tag"
  ];
  var rank = {};
  GAMES.forEach(function (g, i) { rank[g.id] = 1000 + i; });
  FEATURED.forEach(function (id, i) { if (byId[id]) rank[id] = i; });
  // Games whose cover is a sponsor splash screen don't make a good "Today's pick".
  var NO_PICK = ["portal-flash", "mario-kart-flash", "paper-io-2", "duck-life-4"];
  var PICK_POOL = FEATURED.slice(0, 40).filter(function (id) { return byId[id] && NO_PICK.indexOf(id) === -1; });

  var CATS = ["Platformer", "Arcade", "Action", "Adventure", "Puzzle", "Strategy", "Racing", "Sports", "2 Player", "Idle", "Simulation", "Board", "Sandbox"];

  // ---------- Per-browser profile ----------
  var KEY = "fgfa:v1";
  function blankProfile() { return { favs: [], plays: {}, time: {}, last: {}, ui: {}, badges: [], vault: false, infinity: false, look: {}, streak: {} }; }
  function loadProfile() {
    try {
      var p = JSON.parse(localStorage.getItem(KEY));
      if (p && typeof p === "object") {
        var b = blankProfile();
        Object.keys(b).forEach(function (k) { if (p[k] && typeof p[k] === typeof b[k]) b[k] = p[k]; });
        return b;
      }
    } catch (e) {}
    return blankProfile();
  }
  var prof = loadProfile();
  // While a save file is being loaded, the page must not write its old in-memory profile back over it.
  function save() { if (window.__fgfaRestoring) return; try { localStorage.setItem(KEY, JSON.stringify(prof)); } catch (e) {} }
  function isFav(id) { return prof.favs.indexOf(id) !== -1; }

  // ---------- Helpers ----------
  function $(id) { return document.getElementById(id); }
  function fileOf(g) {
    if (g.type === "link") return null;
    if (g.type === "flash") return "flash/" + g.id + ".swf";
    return g.dir ? "games/" + g.id + "/index.html" : "games/" + g.id + ".html";
  }
  function srcOf(g) {
    if (g.type === "link") return g.link;
    return g.type === "flash" ? "flash.html?swf=flash/" + g.id + ".swf" : fileOf(g);
  }
  function thumbOf(g) { return "thumbs/" + g.id + ".webp"; }
  function fmtSize(b) { return b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB"; }
  function ago(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m ago";
    if (s < 86400) return Math.round(s / 3600) + "h ago";
    return Math.round(s / 86400) + "d ago";
  }
  var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  function typeLabel(g) { return g.type === "flash" ? "Flash" : g.type === "link" ? "Official site" : "HTML5"; }
  function needsKeyboard(g) { return g.input === "keys"; }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';

  var toastTimer;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  // ---------- Cards ----------
  function thumbImg(g) {
    var img = new Image();
    img.loading = "lazy"; img.decoding = "async"; img.alt = "";
    img.src = thumbOf(g);
    img.onerror = function () {
      var ph = h("div", "ph-title", g.title);
      img.replaceWith(ph);
    };
    return img;
  }
  // Players per game, from the hourly counts snapshot (assets/stats.js). Null until it loads.
  var PLAYERS = null, HOT = null;
  function fmtCount(n) { return n >= 10000 ? Math.round(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n); }

  function isDevFav(g) { return g.id.indexOf("fancy-pants-adventure") === 0; }
  function card(g) {
    var art = h("article", "card");
    art.style.setProperty("--tint", (META[g.id] && META[g.id].tint) || "#2c2448");
    var a = h("a", "card-link"); a.href = "#" + g.id;
    var th = h("div", "thumb"); th.appendChild(thumbImg(g));
    var n = prof.plays[g.id] || 0;
    if (n) th.appendChild(h("span", "played", n === 1 ? "Played" : "Played " + n + "×"));
    else if (isDevFav(g)) th.appendChild(h("span", "played devfav", "Dev's favorite"));
    var body = h("div", "card-body");
    body.appendChild(h("h3", null, g.title));
    var meta = h("p", "meta");
    meta.appendChild(h("span", null, g.cat));
    meta.appendChild(h("span", "badge " + (g.type === "flash" ? "badge-flash" : g.type === "link" ? "badge-link" : "badge-html"), typeLabel(g)));
    if (coarse && needsKeyboard(g)) meta.appendChild(h("span", "badge badge-keys", "Keyboard"));
    if (PLAYERS) {
      var pn = PLAYERS[g.id] || 0, pc = h("span", "players", fmtCount(pn));
      pc.title = pn === 1 ? "1 person has played this" : pn.toLocaleString() + " people have played this";
      pc.setAttribute("aria-label", pc.title);
      th.appendChild(pc);
    }
    body.appendChild(meta);
    a.appendChild(th); a.appendChild(body);
    var fav = h("button", "fav"); fav.type = "button";
    fav.dataset.fav = g.id;
    fav.setAttribute("aria-pressed", String(isFav(g.id)));
    fav.setAttribute("aria-label", (isFav(g.id) ? "Remove " : "Add ") + g.title + (isFav(g.id) ? " from" : " to") + " favorites");
    fav.innerHTML = HEART;
    art.appendChild(a); art.appendChild(fav);
    return art;
  }

  function toggleFav(id) {
    var i = prof.favs.indexOf(id);
    if (i === -1) prof.favs.push(id); else prof.favs.splice(i, 1);
    save();
    var on = i === -1;
    toast(on ? "Added " + byId[id].title + " to favorites" : "Removed from favorites");
    setTimeout(checkBadges, 900);
    document.querySelectorAll('[data-fav="' + id + '"]').forEach(function (b) {
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", (on ? "Remove " : "Add ") + byId[id].title + (on ? " from" : " to") + " favorites");
    });
    if (current && current.id === id) syncPlayerFav();
    renderChips();
    if (state.cat === "Favorites") renderGrid();
    if (!current) renderShelves();
  }

  // ---------- Lobby ----------
  var state = {
    q: "",
    cat: prof.ui.cat || "All",
    sort: prof.ui.sort || "featured"
  };

  function score(g, q) {
    if (!q) return 1;
    var title = g.title.toLowerCase();
    var hay = [title, g.cat, g.by || "", g.series || "", g.blurb, g.type === "flash" ? "flash" : "html5"].join(" ").toLowerCase();
    var words = q.split(/\s+/).filter(Boolean);
    for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) === -1) return 0;
    if (title.indexOf(q) === 0) return 4;
    if (title.indexOf(q) !== -1) return 3;
    if (words.every(function (w) { return title.indexOf(w) !== -1; })) return 2;
    return 1;
  }

  function visibleGames() {
    var q = state.q.trim().toLowerCase();
    var list = GAMES.filter(function (g) {
      if (state.cat === "Favorites") { if (!isFav(g.id)) return false; }
      else if (state.cat === "Flash") { if (g.type !== "flash") return false; }
      else if (state.cat !== "All" && g.cat !== state.cat) return false;
      return score(g, q) > 0;
    });
    var cmp = {
      featured: function (a, b) { return rank[a.id] - rank[b.id]; },
      az: function (a, b) { return a.title.localeCompare(b.title); },
      recent: function (a, b) { return (prof.last[b.id] || 0) - (prof.last[a.id] || 0) || rank[a.id] - rank[b.id]; },
      popular: function (a, b) { var P = PLAYERS || {}; return (P[b.id] || 0) - (P[a.id] || 0) || rank[a.id] - rank[b.id]; },
      most: function (a, b) { return (prof.plays[b.id] || 0) - (prof.plays[a.id] || 0) || rank[a.id] - rank[b.id]; }
    }[state.sort] || function () { return 0; };
    list.sort(function (a, b) { return q ? (score(b, q) - score(a, q)) || cmp(a, b) : cmp(a, b); });
    return list;
  }

  function renderGrid() {
    var list = visibleGames();
    var grid = $("grid");
    var frag = document.createDocumentFragment();
    list.forEach(function (g) { frag.appendChild(card(g)); });
    grid.replaceChildren(frag);
    $("empty").hidden = list.length > 0;
    if (state.cat === "Favorites" && !prof.favs.length) {
      $("empty").textContent = "No favorites yet. Tap the heart on any game to keep it here.";
    } else {
      $("empty").textContent = "No games match. Try a shorter search or another category.";
    }
    var parts = [];
    if (state.q.trim()) parts.push(list.length + (list.length === 1 ? " game matches" : " games match") + " “" + state.q.trim() + "”");
    else if (state.cat !== "All") parts.push(list.length + (list.length === 1 ? " game" : " games"));
    var found = window.FGFAVault && window.FGFAVault.search(state.q);
    if (found) parts = [found];
    $("result-line").classList.toggle("found", !!found);
    $("result-line").textContent = parts.join("");
    $("result-line").hidden = !parts.length;
  }

  function renderChips() {
    var counts = { All: GAMES.length, Favorites: prof.favs.filter(function (id) { return byId[id]; }).length, Flash: 0 };
    GAMES.forEach(function (g) { counts[g.cat] = (counts[g.cat] || 0) + 1; if (g.type === "flash") counts.Flash++; });
    var names = ["All", "Favorites"].concat(CATS.filter(function (c) { return counts[c]; }), ["Flash"]);
    var wrap = $("chips");
    var frag = document.createDocumentFragment();
    names.forEach(function (c) {
      var b = h("button", "chip" + (c === "Favorites" ? " fav-chip" : "")); b.type = "button";
      b.dataset.cat = c;
      b.setAttribute("aria-pressed", String(state.cat === c));
      if (c === "Favorites") b.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style="fill:currentColor"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>');
      b.appendChild(document.createTextNode(c === "Flash" ? "All Flash" : c));
      b.appendChild(h("b", null, String(counts[c] || 0)));
      frag.appendChild(b);
    });
    wrap.replaceChildren(frag);
  }

  function renderSide() {
    var played = Object.keys(prof.plays).filter(function (id) { return byId[id]; });
    var secs = Object.keys(prof.time).reduce(function (s, id) { return s + (prof.time[id] || 0); }, 0);
    $("c-total").textContent = GAMES.length;
    $("c-played").textContent = played.length;
    var hrs = secs / 3600;
    $("c-hours").textContent = hrs < 10 ? hrs.toFixed(1) : Math.round(hrs);
    renderProgress();
  }

  function renderProgress() {
    var st = stats(), L = levelNow(st), got = prof.badges || [];
    $("pg-level").textContent = L.lvl;
    $("pg-xp").textContent = prof.infinity ? "LEVEL INFINITY" : L.max ? "MAX LEVEL" : L.into + " / " + L.need + " XP to level " + (L.lvl + 1);
    $("pg-fill").style.width = Math.round(100 * L.into / L.need) + "%";
    var next = BADGES.filter(function (b) { return got.indexOf(b.id) === -1; })
      .sort(function (a, b) { return (st[b.key] / b.goal) - (st[a.key] / a.goal); })[0];
    var box = $("pg-next");
    box.replaceChildren();
    if (next) {
      box.appendChild(h("span", "pg-icon", next.icon));
      var t = h("div"); t.appendChild(h("b", null, "Next badge: " + next.name)); t.appendChild(h("span", null, next.desc));
      var bar = h("div", "pg-mini"); var f = h("span"); f.style.width = Math.min(100, Math.round(100 * st[next.key] / next.goal)) + "%"; bar.appendChild(f);
      t.appendChild(bar);
      t.appendChild(h("small", null, Math.min(st[next.key], next.goal) + " / " + next.goal));
      box.appendChild(t);
    } else {
      box.appendChild(h("b", null, "Every badge unlocked. Legend."));
    }
    $("pg-count").textContent = got.length + " of " + BADGES.length + " badges";
  }

  var pickIndex = (function () {
    var d = new Date(), key = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    return key % PICK_POOL.length;
  })();
  // The first slot belongs to the arcade's own game; the rest rotate daily.
  var OWN_GAME = "doodle-rumors";
  function pickAt(i) { return i === dotBase && byId[OWN_GAME] ? OWN_GAME : PICK_POOL[i % PICK_POOL.length]; }
  function renderFeature() {
    var g = byId[pickAt(pickIndex)];
    if (!g) return;
    $("feature-eyebrow").textContent = g.id === OWN_GAME ? "New: made for this site" : "Today's pick";
    $("feature-title").textContent = g.title;
    $("feature-by").textContent = [g.cat, typeLabel(g), g.by].filter(Boolean).join(" · ");
    $("feature-blurb").textContent = g.blurb;
    $("feature-play").href = "#" + g.id;
    $("feature-art").href = "#" + g.id;
    var img = $("feature-img");
    img.onerror = function () { img.removeAttribute("src"); };
    img.classList.remove("in"); void img.offsetWidth; img.classList.add("in");
    img.src = thumbOf(g);
    // Absolute on purpose: a relative url() inside a custom property resolves against the stylesheet.
    $("feature").style.setProperty("--art", 'url("' + new URL(thumbOf(g), location.href).href + '")');
    $("feature").style.setProperty("--tint", (META[g.id] && META[g.id].tint) || "#2c2448");
    renderDots();
  }

  // The featured box shows a small rotation of picks, starting from today's.
  var DOT_COUNT = 6, dotBase = pickIndex;
  function renderDots() {
    var wrap = $("feature-dots"), frag = document.createDocumentFragment();
    for (var i = 0; i < DOT_COUNT; i++) {
      var gid = pickAt(dotBase + i), d = h("button", "dot");
      d.type = "button"; d.dataset.i = i;
      d.setAttribute("role", "tab");
      d.setAttribute("aria-label", byId[gid].title); d.title = byId[gid].title;
      var di = new Image(); di.alt = ""; di.src = thumbOf(byId[gid]); d.appendChild(di);
      d.setAttribute("aria-selected", String((pickIndex - dotBase) % DOT_COUNT === i));
      frag.appendChild(d);
    }
    wrap.replaceChildren(frag);
  }
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var featurePaused = false;
  setInterval(function () {
    if (reduceMotion || featurePaused || current || document.hidden) return;
    pickIndex = dotBase + ((pickIndex - dotBase + 1) % DOT_COUNT);
    renderFeature();
  }, 7000);

  // ---------- Shelves: rows of games on the home view ----------
  // What new people picked up over the last few days (tools/fetch_counts.js works that out). Until enough has
  // happened it falls back to all-time players, and to a hand-picked list if the counts can't be loaded.
  function hotShelf() {
    var P = PLAYERS || {}, by = function (m) { return GAMES.filter(function (g) { return m[g.id] > 0; }).sort(function (a, b) { return m[b.id] - m[a.id] || (P[b.id] || 0) - (P[a.id] || 0) || rank[a.id] - rank[b.id]; }); };
    var now = by(HOT || {}), ever = by(P);
    if (now.length >= 8) return { id: "hot", title: "Hot right now", note: "Picking up the most new players lately", games: now.slice(0, 12) };
    if (ever.length >= 8) return { id: "hot", title: "Hot right now", note: "The most-played games on the site", games: ever.slice(0, 12) };
    return { id: "popular", title: "Popular games", games: FEATURED.slice(0, 12).map(function (id) { return byId[id]; }).filter(Boolean) };
  }
  // Games that feel alike even when their categories differ.
  var ALIKE = [
    "slope slope-2 tunnel-rush run-3 helix-jump snow-rider-3d drift-boss", "subway-surfers temple-run-2 jetpack-joyride crossy-road dino flappy-bird doodle-jump",
    "moto-x3m moto-x3m-winter moto-x3m-pool-party moto-x3m-spooky-land drive-mad eggy-car happy-wheels earn-to-die polytrack", "retro-bowl basketball-stars basket-bros basket-random soccer-random boxing-random",
    "rooftop-snipers gun-mayhem gun-mayhem-2 super-smash-flash super-smash-flash-2 boxing-random tag stick-war", "ovo big-tower-tiny-square level-devil celeste-classic unfair-mario the-worlds-hardest-game worlds-hardest-game-2 this-is-the-only-level choppy-orc just-one-boss",
    "cookie-clicker idle-breakout universal-paperclips monkey-mart learn-to-fly-idle tiny-fishing motherload", "learn-to-fly learn-to-fly-2 learn-to-fly-3 burrito-bison-revenge duck-life-4 swords-and-souls",
    "bloons-td-4 bloons-td-5 age-of-war stick-war minecraft-td storm-the-house-2 jacksmith", "2048 hextris watermelon-game little-alchemy bloxorz portal-flash", "fruit-ninja knife-hit helix-jump stickman-hook paper-io-2 watermelon-game",
    "fireboy-and-watergirl fireboy-and-watergirl-2 bad-ice-cream tag red-ball-4", "the-impossible-quiz riddle-school riddle-school-2 henry-stickmin-fleeing-the-complex achievement-unlocked bitlife", "full-screen-mario super-mario-63 unfair-mario fancy-pants-adventure fancy-pants-adventure-3 red-ball-4 run-3",
    "minecraft-classic minecraft-td motherload little-alchemy bitlife", "smash-karts paper-io-2 polytrack super-smash-flash-2 awesome-tanks doodle-rumors"
  ].map(function (s) { return s.split(" "); });
  function becauseShelves(played) {
    // The two recent games you've spent the most time on, as long as they're different kinds of game.
    var seeds = played.slice(0, 8).sort(function (a, b) { return (prof.time[b.id] || 0) - (prof.time[a.id] || 0) || prof.last[b.id] - prof.last[a.id]; }), shown = {}, out = [];
    seeds.forEach(function (seed) {
      if (out.length > 1 || out.some(function (s) { return s.seed.cat === seed.cat; })) return;
      var pts = function (g) {
        var n = 0; ALIKE.forEach(function (l) { if (l.indexOf(seed.id) !== -1 && l.indexOf(g.id) !== -1) n += 6; });
        if (seed.series && g.series === seed.series) n += 4;
        if (g.cat === seed.cat) n += 3;
        if (seed.by && g.by === seed.by) n += 2;
        return n && n + Math.min(2, ((PLAYERS || {})[g.id] || 0) / 15);
      };
      var list = GAMES.filter(function (g) { return !prof.plays[g.id] && !shown[g.id] && pts(g) > 0; }).sort(function (a, b) { return pts(b) - pts(a) || rank[a.id] - rank[b.id]; }).slice(0, 10);
      if (list.length < 4) return;
      list.forEach(function (g) { shown[g.id] = 1; });
      out.push({ id: "because", title: "Because you played " + seed.title, note: out.length ? "" : "Ones you haven't tried yet", games: list, seed: seed });
    });
    return out;
  }
  function shelfList() {
    var played = Object.keys(prof.last).filter(function (id) { return byId[id]; })
      .sort(function (a, b) { return prof.last[b] - prof.last[a]; }).map(function (id) { return byId[id]; });
    var byRank = function (a, b) { return rank[a.id] - rank[b.id]; };
    var pick = function (fn) { return GAMES.filter(fn).sort(byRank); };
    return [
      { id: "continue", title: "Jump back in", games: played.slice(0, 14) },
      hotShelf()
    ].concat(becauseShelves(played), [
      { id: "favs", title: "Your favorites", games: prof.favs.map(function (id) { return byId[id]; }).filter(Boolean) },
      { id: "friends", title: "Play with a friend", note: "On one keyboard, or online with a room code", games: pick(function (g) { return g.cat === "2 Player"; }) },
      { id: "quick", title: "Quick games", note: "Jump in, play a round, jump out", games: pick(function (g) { return g.cat === "Arcade"; }) },
      { id: "platformers", title: "Platformers", games: pick(function (g) { return g.cat === "Platformer"; }).slice(0, 18) },
      { id: "idle", title: "Click, build, upgrade", games: pick(function (g) { return g.cat === "Idle" || g.cat === "Simulation"; }) },
      { id: "flash", title: "Classic Flash", note: "Back from the 2000s", games: pick(function (g) { return g.type === "flash"; }).slice(0, 20) }
    ]).filter(function (s) { return s.games.length >= (s.id === "continue" || s.id === "favs" ? 1 : 4); });
  }
  var ARROW_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ARROW_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  // The "Developer's favorite" banner: one tile per Fancy Pants game, in order.
  function renderFancy() {
    var frag = document.createDocumentFragment();
    GAMES.filter(isDevFav).forEach(function (g) {
      var li = h("li"), a = h("a"); a.href = "#" + g.id;
      var im = new Image(); im.alt = ""; im.loading = "lazy"; im.src = thumbOf(g);
      a.appendChild(im); a.appendChild(h("span", null, g.title.replace(/^.*?: /, "")));
      li.appendChild(a); frag.appendChild(li);
    });
    $("fancy-worlds").replaceChildren(frag);
  }
  function renderShelves() {
    var wrap = $("shelves");
    var show = state.cat === "All" && !state.q.trim();
    wrap.hidden = !show;
    $("fancy").hidden = !show;
    if (!show) return;
    var frag = document.createDocumentFragment();
    shelfList().forEach(function (sh) {
      var sec = h("section", "shelf shelf-" + sh.id); sec.setAttribute("aria-label", sh.title);
      var head = h("div", "shelf-head");
      var t = h("div"); t.appendChild(h("h2", null, sh.title)); if (sh.note) t.appendChild(h("p", null, sh.note));
      var nav = h("div", "shelf-nav");
      var l = h("button", "icon-btn"); l.type = "button"; l.dataset.dir = "-1"; l.setAttribute("aria-label", "Scroll " + sh.title + " left"); l.innerHTML = ARROW_L;
      var r = h("button", "icon-btn"); r.type = "button"; r.dataset.dir = "1"; r.setAttribute("aria-label", "Scroll " + sh.title + " right"); r.innerHTML = ARROW_R;
      nav.appendChild(l); nav.appendChild(r);
      head.appendChild(t); head.appendChild(nav);
      var row = h("div", "shelf-row");
      sh.games.forEach(function (g) { row.appendChild(card(g)); });
      sec.appendChild(head); sec.appendChild(row);
      frag.appendChild(sec);
    });
    wrap.replaceChildren(frag);
  }

  // ---------- Daily streak ----------
  // Play any game on a day and that day counts. A shield (one every ten levels, three at most) covers a missed day.
  function dayOf(t) { var d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  (function seedStreak() { // people who were already playing get credit for the days this browser remembers
    var k = prof.streak; if (k.days) return;
    var set = {}, today = dayOf(Date.now()); Object.keys(prof.last).forEach(function (id) { set[dayOf(prof.last[id])] = 1; });
    var d = set[today] ? today : today - 1, n = 0; k.last = 0; if (set[d]) k.last = d;
    k.days = []; while (set[d]) { n++; k.days.unshift(d--); }
    k.days = k.days.slice(-14); k.n = k.best = n; k.shields = 0; k.paid = 0; k.xp = 0;
  })();
  function streakNow() {
    var k = prof.streak, gap = dayOf(Date.now()) - k.last, missed = Math.max(0, gap - 1);
    return { n: k.n && missed <= k.shields ? k.n : 0, today: gap <= 0 && !!k.n, covered: missed > 0 && missed <= k.shields ? missed : 0 };
  }
  function touchStreak() {
    var k = prof.streak, now = streakNow(); if (now.today) return;
    if (now.n) k.shields -= now.covered;
    k.n = now.n + 1; k.last = dayOf(Date.now()); k.best = Math.max(k.best, k.n); k.days = k.days.concat(k.last).slice(-14);
    var gain = 15 + 5 * Math.min(k.n, 7); k.xp += gain;
    setTimeout(function () { toast("🔥 " + (k.n === 1 ? "Streak started" : k.n + "-day streak") + "! +" + gain + " XP" + (now.n && now.covered ? ". A shield saved it" : "")); }, 300);
  }
  function renderStreak() {
    var k = prof.streak, now = streakNow(), today = dayOf(Date.now()), box = $("streak"), week = h("span", "streak-week");
    box.classList.toggle("lit", now.today);
    for (var i = 6; i >= 0; i--) {
      var d = today - i, dot = h("i", k.days.indexOf(d) !== -1 ? "on" : i ? "" : "now", "SMTWTFS"[new Date(d * 864e5).getUTCDay()]); week.appendChild(dot);
    }
    week.setAttribute("aria-hidden", "true");
    var t = h("div"); t.appendChild(h("b", null, now.n ? now.n + "-day streak" : "Start a streak"));
    t.appendChild(h("span", null, now.today ? "Done for today. Come back tomorrow." : now.covered ? "A shield is covering you. Play today to keep it." : now.n ? "Play any game today to keep it going." : "Play any game today for bonus XP."));
    var sh = h("span", "streak-shields", "🛡️ " + k.shields); sh.title = "Streak shields. Each one covers a day you miss. You get one every 10 levels, up to 3."; sh.setAttribute("aria-label", k.shields + " streak shields");
    box.replaceChildren(h("span", "streak-fire", "🔥"), t, sh, week);
  }

  // ---------- Levels and badges ----------
  function stats() {
    var played = Object.keys(prof.plays).filter(function (id) { return byId[id]; });
    var plays = played.reduce(function (n, id) { return n + prof.plays[id]; }, 0);
    var secs = Object.keys(prof.time).reduce(function (n, id) { return n + (prof.time[id] || 0); }, 0);
    var cats = {}, flash = 0, two = 0;
    played.forEach(function (id) { var g = byId[id]; cats[g.cat] = 1; if (g.type === "flash") flash++; if (g.cat === "2 Player") two++; });
    var series = {};
    GAMES.forEach(function (g) { if (g.series) (series[g.series] = series[g.series] || []).push(g.id); });
    var fullSeries = Object.keys(series).filter(function (k) { return series[k].length >= 3 && series[k].every(function (id) { return prof.plays[id]; }); });
    return { unique: played.length, plays: plays, mins: Math.floor(secs / 60), cats: Object.keys(cats).length, flash: flash, two: two,
             favs: prof.favs.length, fullSeries: fullSeries.length, vault: prof.vault ? 1 : 0, streak: prof.streak.best || 0 };
  }
  var BADGES = [
    { id: "first", icon: "🎮", name: "Press Start", desc: "Play your first game", key: "unique", goal: 1 },
    { id: "five", icon: "🕹️", name: "Warming Up", desc: "Try 5 different games", key: "unique", goal: 5 },
    { id: "ten", icon: "🧭", name: "Explorer", desc: "Try 10 different games", key: "unique", goal: 10 },
    { id: "cats", icon: "🌈", name: "Variety Pack", desc: "Play a game in 8 different categories", key: "cats", goal: 8 },
    { id: "friends", icon: "🤝", name: "Couch Co-op", desc: "Play 3 two-player games", key: "two", goal: 3 },
    { id: "favs", icon: "💖", name: "Collector", desc: "Save 5 favorites", key: "favs", goal: 5 },
    { id: "flash", icon: "💾", name: "Flashback", desc: "Play 10 classic Flash games", key: "flash", goal: 10 },
    { id: "series", icon: "📚", name: "Binge Player", desc: "Play every game in a series", key: "fullSeries", goal: 1 },
    { id: "hour", icon: "⏱️", name: "Marathon", desc: "Play for an hour in total", key: "mins", goal: 60 },
    { id: "thirty", icon: "🗺️", name: "Globetrotter", desc: "Try 30 different games", key: "unique", goal: 30 },
    { id: "fifty", icon: "🔥", name: "Regular", desc: "Start 50 game sessions", key: "plays", goal: 50 },
    { id: "hundred", icon: "👑", name: "Completionist", desc: "Try 100 different games", key: "unique", goal: 100 },
    { id: "streak3", icon: "✨", name: "On a Roll", desc: "Play 3 days in a row", key: "streak", goal: 3 },
    { id: "streak7", icon: "📅", name: "Full Week", desc: "Play 7 days in a row", key: "streak", goal: 7 },
    { id: "streak30", icon: "🌋", name: "Unstoppable", desc: "Play 30 days in a row", key: "streak", goal: 30 },
    { id: "vault", icon: "🗝️", name: "Safecracker", desc: "Crack the secret vault", key: "vault", goal: 1 }
  ];
  BADGES.forEach(function (b) { b.test = function (s) { return s[b.key] >= b.goal; }; });
  function xpOf(s) { return s.unique * 25 + s.plays * 5 + s.mins * 2 + s.favs * 5 + (prof.badges || []).length * 50 + (prof.streak.xp || 0); }
  // Going from level n to n + 1 takes 100 + 10 * (n - 1) XP. There is a reward at every level (assets/rewards.js), so all 99 have to be reachable.
  function levelOf(xp) {
    var lvl = 1, need = 100;
    while (xp >= need) { xp -= need; lvl++; need = 100 + 10 * (lvl - 1); }
    return { lvl: lvl, into: xp, need: need };
  }
  // Cracking the secret vault (assets/vault.js) sets the level to the maximum.
  var MAX_LEVEL = 99;
  function levelNow(s) {
    var L = levelOf(xpOf(s));
    if (prof.infinity) return { lvl: "∞", into: 1, need: 1, max: true };
    return prof.vault && L.lvl <= MAX_LEVEL ? { lvl: MAX_LEVEL, into: 1, need: 1, max: true } : L;
  }
  function renderLevel() {
    var L = levelNow(stats());
    $("level-num").textContent = L.lvl;
    document.body.classList.toggle("infinite", !!prof.infinity);
    if (prof.infinity) { $("level-label").textContent = "Level Infinity"; $("level-fill").style.width = "100%"; return L; }
    $("level-label").textContent = "Level " + L.lvl + (L.max ? ", the maximum" : ", " + L.into + " of " + L.need + " XP");
    $("level-fill").style.width = Math.round(100 * L.into / L.need) + "%";
    return L;
  }
  function checkBadges() {
    var s = stats(), got = prof.badges || (prof.badges = []), before = levelNow(s).lvl, fresh = [];
    BADGES.forEach(function (b) { if (got.indexOf(b.id) === -1 && b.test(s)) { got.push(b.id); fresh.push(b); } });
    if (fresh.length) {
      save();
      var b = fresh[fresh.length - 1];
      toast(b.icon + " Badge unlocked: " + b.name);
      confetti();
    }
    var L = renderLevel();
    if (!current) { renderProgress(); if (rewardsOn) window.FGFARewards.refresh(); }
    var tens = prof.infinity ? 9 : Math.min(9, Math.floor(L.lvl / 10)), k = prof.streak;
    if (tens > k.paid) { k.shields = Math.min(3, k.shields + tens - k.paid); k.paid = tens; save(); if (!current) renderStreak(); }
    if (prof.infinity) return before;
    if (L.lvl > (prof.ui.lastLevel || 1)) {
      if (prof.ui.lastLevel) { if (!fresh.length) toast("⭐ Level up! You're level " + L.lvl); confetti(); if (window.FGFARewards) window.FGFARewards.levelUp(prof.ui.lastLevel, L.lvl); }
      prof.ui.lastLevel = L.lvl; save();
    } else if (!prof.ui.lastLevel) { prof.ui.lastLevel = L.lvl; save(); }
    return before;
  }
  function openBadges() {
    var s = stats(), L = levelNow(s), got = prof.badges || [];
    $("badges-level").textContent = "Level " + L.lvl;
    $("xp-fill").style.width = Math.round(100 * L.into / L.need) + "%";
    $("xp-text").textContent = L.max ? "MAX" : L.into + " / " + L.need + " XP";
    var frag = document.createDocumentFragment();
    BADGES.forEach(function (b) {
      var on = got.indexOf(b.id) !== -1, li = h("li", "badge-item" + (on ? " on" : ""));
      li.appendChild(h("span", "badge-icon", b.icon));
      var t = h("div"); t.appendChild(h("b", null, b.name)); t.appendChild(h("span", null, b.desc)); li.appendChild(t);
      li.appendChild(h("span", "badge-state", on ? "Unlocked" : "Locked"));
      frag.appendChild(li);
    });
    $("badge-list").replaceChildren(frag);
    var d = $("badges");
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  // A short burst of confetti from the top of the screen.
  function confetti() {
    if (reduceMotion) return;
    var c = document.createElement("canvas"); c.className = "confetti";
    c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    var ctx = c.getContext("2d"), cs = getComputedStyle(document.documentElement);
    var colors = [cs.getPropertyValue("--amber"), cs.getPropertyValue("--teal"), cs.getPropertyValue("--pink"), "#ffffff", "#8f7bff"];
    var bits = [], shape = window.FGFARewards && window.FGFARewards.confetti();
    for (var i = 0; i < (shape ? 70 : 140); i++) bits.push({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.4, vx: (Math.random() - 0.5) * 4,
      vy: 2 + Math.random() * 4, r: 4 + Math.random() * 5, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: colors[i % colors.length] });
    var start = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, c.width, c.height);
      bits.forEach(function (b) {
        b.x += b.vx; b.y += b.vy; b.vy += 0.05; b.a += b.va;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = b.c;
        if (shape) { ctx.font = b.r * 3.4 + "px system-ui, sans-serif"; ctx.fillText(shape, 0, 0); } else ctx.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2);
        ctx.restore();
      });
      if (t - start < 2600) requestAnimationFrame(frame); else c.remove();
    })(start);
  }

  // ---------- Color themes ----------
  var THEMES = [
    { id: "amber", name: "Arcade amber", color: "#ffb547", ink: "#2a1a00" },
    { id: "teal", name: "Neon teal", color: "#4de2cf", ink: "#04231f" },
    { id: "pink", name: "Bubblegum", color: "#ff7ab0", ink: "#2e0716" },
    { id: "lime", name: "Slime green", color: "#a6f05a", ink: "#132400" },
    { id: "sky", name: "Sky blue", color: "#6cb8ff", ink: "#04162b" },
    { id: "violet", name: "Grape", color: "#b18cff", ink: "#1a0b38" }
  ];
  function applyTheme(id) {
    var t = THEMES.filter(function (x) { return x.id === id; })[0] || THEMES[0];
    var r = document.documentElement.style;
    r.setProperty("--amber", t.color); r.setProperty("--amber-ink", t.ink);
    document.querySelectorAll(".swatch").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.theme === t.id)); });
  }
  // A color or skin from the rewards wins over the picker; picking a swatch takes the reward color off again.
  function accent(hex) {
    applyTheme(prof.ui.theme);
    if (!hex) return;
    document.documentElement.style.setProperty("--amber", hex); document.documentElement.style.setProperty("--amber-ink", "#170f22");
    document.querySelectorAll(".swatch").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
  }
  function renderThemes() {
    var pop = $("theme-pop"), frag = document.createDocumentFragment();
    THEMES.forEach(function (t) {
      var b = h("button", "swatch"); b.type = "button"; b.dataset.theme = t.id; b.title = t.name;
      b.setAttribute("aria-label", t.name); b.style.setProperty("--sw", t.color);
      frag.appendChild(b);
    });
    pop.replaceChildren(frag);
    applyTheme(prof.ui.theme);
  }

  // ---------- Random game slot machine ----------
  var spinning = false;
  function spinTo(pick, pool) {
    if (reduceMotion || spinning) { location.hash = pick.id; return; }
    spinning = true;
    var strip = $("reel"), frag = document.createDocumentFragment(), N = 22, items = [];
    for (var i = 0; i < N; i++) items.push(pool[Math.floor(Math.random() * pool.length)]);
    items.push(pick);
    items.forEach(function (g) {
      var cell = h("div", "reel-cell"); var img = new Image(); img.alt = ""; img.src = thumbOf(g);
      cell.appendChild(img); cell.appendChild(h("span", null, g.title)); frag.appendChild(cell);
    });
    strip.style.transition = "none"; strip.style.transform = "translateY(0)";
    strip.replaceChildren(frag);
    $("spin-label").innerHTML = "&nbsp;";
    $("spin").hidden = false;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var cellH = strip.firstChild.getBoundingClientRect().height;
        strip.style.transition = "transform 2.4s cubic-bezier(.12,.75,.15,1)";
        strip.style.transform = "translateY(" + (-cellH * N) + "px)";
      });
    });
    setTimeout(function () { $("spin-label").textContent = pick.title + "!"; }, 2450);
    setTimeout(function () { $("spin").hidden = true; spinning = false; location.hash = pick.id; }, 3300);
  }

  var rewardsOn = false;
  function renderLobby() {
    renderFeature(); renderSide(); renderChips(); renderShelves(); renderGrid(); renderLevel(); renderStreak();
    if (window.FGFARewards && rewardsOn) window.FGFARewards.lobby();
    $("sort").value = state.sort;
  }

  // ---------- Player ----------
  var current = null, frame = null, lobbyScroll = 0, tick = null, unsaved = 0;

  function syncPlayerFav() {
    var on = isFav(current.id), b = $("p-fav");
    b.dataset.fav = current.id;
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "Remove from favorites" : "Add to favorites");
  }

  function layout() {
    if (!current) return;
    var box = $("frame-box"), stage = $("pstage");
    if (document.fullscreenElement === box) { box.style.width = ""; box.style.height = ""; return; }
    var cs = getComputedStyle(stage);
    var availW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var availH = window.innerHeight - $("player").querySelector(".pbar").offsetHeight - 20;
    availH = Math.max(availH, 240);
    var w = availW, hh = availH;
    if (current.aspect) {
      if (w / hh > current.aspect) w = hh * current.aspect; else hh = w / current.aspect;
    }
    box.style.width = Math.floor(w) + "px";
    box.style.height = Math.floor(hh) + "px";
  }

  function focusGame() {
    if (!frame) return;
    try { frame.focus(); frame.contentWindow && frame.contentWindow.focus(); } catch (e) {}
  }

  // Keys games use that also scroll a web page. Many games don't stop the browser's default action,
  // so the keypress scrolls the page around the game and pushes it off screen.
  var SCROLL_KEYS = { " ": 1, "Spacebar": 1, "ArrowUp": 1, "ArrowDown": 1, "ArrowLeft": 1, "ArrowRight": 1, "PageUp": 1, "PageDown": 1 };
  function isTyping(t) {
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  }
  // Stop those keys from scrolling inside the game's frame (and any frames it opens). This listens in the
  // bubbling phase, after the game has seen the key: the Flash player ignores keys that were already
  // marked as handled, so blocking them any earlier broke the controls of Flash games.
  function blockScrollKeys(win) {
    try {
      if (!win || win.__fgfaKeys) return;
      win.__fgfaKeys = true;
      win.addEventListener("keydown", function (e) {
        if (SCROLL_KEYS[e.key] && !isTyping(e.target)) e.preventDefault();
      }, false);
      Array.prototype.forEach.call(win.document.querySelectorAll("iframe"), function (f) {
        f.addEventListener("load", function () { blockScrollKeys(f.contentWindow); });
        blockScrollKeys(f.contentWindow);
      });
    } catch (e) { /* a frame from another site can't be reached; nothing to do */ }
  }

  var launch = null;
  // Games that only run on their creator's own site get a launch screen instead of a frame.
  function showLaunch(box) {
    $("loading").hidden = true;
    launch = h("div", "launch");
    launch.style.setProperty("--cover", "url(\"" + new URL(thumbOf(current), location.href).href + "\")");
    var inner = h("div", "launch-inner");
    inner.appendChild(h("p", "eyebrow", "Plays on its official page"));
    inner.appendChild(h("h2", null, current.title));
    inner.appendChild(h("p", null, current.siteNote || "The newest version of this game lives on its creator's website. It opens in a new tab."));
    var a = h("a", "btn btn-primary", "Play on " + new URL(current.link).hostname.replace(/^www\./, ""));
    a.href = current.link; a.target = "_blank"; a.rel = "noopener";
    inner.appendChild(a);
    launch.appendChild(inner);
    box.appendChild(launch);
  }

  function loadFrame() {
    var box = $("frame-box");
    if (frame) { frame.remove(); frame = null; }
    if (launch) { launch.remove(); launch = null; }
    // Official sites that allow it ("embed": true) run right here in the player; the rest open in a new tab.
    if (current.type === "link" && !current.embed) { showLaunch(box); return; }
    $("loading").hidden = false;
    $("loading-text").textContent = "Loading " + current.title;
    var m = META[current.id];
    $("loading-size").textContent = m && m.size ? fmtSize(m.size) : "";
    frame = document.createElement("iframe");
    frame.title = current.title;
    frame.setAttribute("allow", "autoplay; fullscreen; gamepad; pointer-lock; clipboard-write");
    frame.setAttribute("allowfullscreen", "");
    // Everything a game needs, minus "allow-top-navigation": some games (and sponsor buttons inside them)
    // try to replace the whole page with themselves, which kicked players out of the arcade.
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-orientation-lock allow-presentation");
    frame.addEventListener("load", function () {
      $("loading").hidden = true;
      blockScrollKeys(frame.contentWindow);
      focusGame();
    });
    frame.src = srcOf(current);
    box.appendChild(frame);
  }

  function renderInfo(g) {
    $("p-blurb").textContent = g.blurb;
    var facts = $("p-facts");
    facts.replaceChildren();
    facts.appendChild(h("span", "fact", g.cat));
    facts.appendChild(h("span", "fact", g.id === OWN_GAME ? "Made for this site" : g.type === "flash" ? "Flash, runs with Ruffle" : g.type === "link" ? (g.embed ? "Runs from the official site" : "Plays on its official page") : "HTML5"));
    var m = META[g.id];
    if (m && m.size) facts.appendChild(h("span", "fact", fmtSize(m.size)));
    if (needsKeyboard(g)) facts.appendChild(h("span", "fact" + (coarse ? " warn" : ""), coarse ? "Needs a keyboard" : "Keyboard"));
    else if (g.input === "mouse") facts.appendChild(h("span", "fact", "Mouse or touch"));
    else facts.appendChild(h("span", "fact", "Keyboard and mouse"));
    if (window.caches && caches.match && fileOf(g)) {
      caches.match(fileOf(g), { ignoreSearch: true }).then(function (r) {
        if (r && current === g) facts.appendChild(h("span", "fact ok", "Saved for offline"));
      }).catch(function () {});
    }

    var dl = $("p-controls");
    dl.replaceChildren();
    (g.controls || []).forEach(function (c) {
      var dt = h("dt");
      c[0].split(" / ").forEach(function (k) { dt.appendChild(h("kbd", null, k)); });
      dl.appendChild(dt);
      dl.appendChild(h("dd", null, c[1]));
    });

    var same = g.series ? GAMES.filter(function (x) { return x.series === g.series && x.id !== g.id; }) : [];
    var pool = same.length ? same : GAMES.filter(function (x) { return x.cat === g.cat && x.id !== g.id; });
    if (same.length && same.length < 6) {
      pool = pool.concat(GAMES.filter(function (x) { return x.cat === g.cat && x.id !== g.id && same.indexOf(x) === -1; }));
    }
    pool.sort(function (a, b) {
      var sa = a.series === g.series && g.series ? 0 : 1, sb = b.series === g.series && g.series ? 0 : 1;
      return sa - sb || rank[a.id] - rank[b.id];
    });
    $("more-title").textContent = same.length ? (g.series === "eddynardo" ? "More from eddynardo" : "More in the " + g.series + " series") : "More " + g.cat.toLowerCase() + " games";
    var more = $("more"); var frag = document.createDocumentFragment();
    pool.slice(0, 6).forEach(function (x) { frag.appendChild(card(x)); });
    more.replaceChildren(frag);
  }

  function openGame(g) {
    if (current && current.id === g.id) return;
    if (!current) lobbyScroll = window.scrollY;
    stopTimer();
    current = g;
    document.body.classList.add("playing");
    $("lobby").hidden = true;
    $("player").hidden = false;
    document.title = g.title + " · Free Games For All";
    $("p-title").textContent = g.title;
    $("p-by").textContent = g.by ? "by " + g.by : (g.type === "flash" ? "Classic Flash game" : "HTML5 game");
    $("p-newtab").href = g.type === "link" ? srcOf(g) : "./#" + g.id; // the arcade page, so live messages still show
    syncPlayerFav();
    renderInfo(g);
    window.scrollTo(0, 0);
    layout();
    loadFrame();
    prof.plays[g.id] = (prof.plays[g.id] || 0) + 1;
    prof.last[g.id] = Date.now();
    touchStreak();
    save();
    if (window.FGFAStats) window.FGFAStats.game(g.id, function (n) {
      if (current !== g) return;
      var f = h("span", "fact", n === 1 ? "1 player" : window.FGFAStats.fmt(n) + " players");
      $("p-facts").appendChild(f);
    });
    startTimer();
    setTimeout(checkBadges, 1200);
  }

  function closeGame() {
    if (!current) return;
    stopTimer();
    if (frame) { frame.src = "about:blank"; frame.remove(); frame = null; }
    if (launch) { launch.remove(); launch = null; }
    current = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    document.body.classList.remove("playing");
    $("player").hidden = true;
    $("lobby").hidden = false;
    document.title = "Free Games For All";
    renderLobby();
    window.scrollTo(0, lobbyScroll);
  }

  function startTimer() {
    tick = setInterval(function () {
      if (!current || document.hidden) return;
      prof.time[current.id] = (prof.time[current.id] || 0) + 5;
      if (++unsaved >= 6) { unsaved = 0; save(); checkBadges(); }
    }, 5000);
  }
  function stopTimer() { if (tick) { clearInterval(tick); tick = null; save(); unsaved = 0; } }

  function route() {
    var id = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (id === "browse") {
      if (current) closeGame();
      $("lobby").hidden = true; $("web").hidden = false;
      document.title = "Web · Free Games For All";
      $("web-nav").setAttribute("aria-current", "page");
      window.scrollTo(0, 0);
      if (window.FGFAWeb) window.FGFAWeb.show();
      return;
    }
    var wasWeb = !$("web").hidden;
    $("web").hidden = true;
    $("web-nav").removeAttribute("aria-current");
    if (id && byId[id]) openGame(byId[id]);
    else {
      closeGame();
      $("lobby").hidden = false;
      if (wasWeb) { document.title = "Free Games For All"; renderLobby(); window.scrollTo(0, 0); }
    }
  }

  function randomGame() {
    var list = visibleGames();
    if (!list.length) list = GAMES;
    var pick = list[Math.floor(Math.random() * list.length)];
    if (current && list.length > 1 && pick.id === current.id) return randomGame();
    spinTo(pick, list);
  }

  // ---------- Events ----------
  $("q").addEventListener("input", function (e) { state.q = e.target.value; renderShelves(); renderGrid(); });
  $("q").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      var first = visibleGames()[0];
      if (first) location.hash = first.id;
    } else if (e.key === "Escape") {
      e.target.value = ""; state.q = ""; renderShelves(); renderGrid(); e.target.blur();
    }
  });
  $("chips").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    state.cat = b.dataset.cat;
    prof.ui.cat = state.cat; save();
    renderChips(); renderShelves(); renderGrid();
  });
  $("sort").addEventListener("change", function (e) {
    state.sort = e.target.value; prof.ui.sort = state.sort; save(); renderGrid();
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-fav]");
    if (b) { e.preventDefault(); toggleFav(b.dataset.fav); }
    // After using a toolbar button, put the keyboard back on the game.
    if (current && e.target.closest(".pbar") && !e.target.closest("#back, #p-newtab")) setTimeout(focusGame, 0);
  });
  $("random").addEventListener("click", randomGame);
  $("feature-dots").addEventListener("click", function (e) {
    var d = e.target.closest(".dot"); if (!d) return;
    pickIndex = dotBase + (+d.dataset.i); renderFeature();
  });
  ["mouseenter", "focusin"].forEach(function (ev) { $("feature").addEventListener(ev, function () { featurePaused = true; }); });
  ["mouseleave", "focusout"].forEach(function (ev) { $("feature").addEventListener(ev, function () { featurePaused = false; }); });
  $("shelves").addEventListener("click", function (e) {
    var b = e.target.closest("[data-dir]"); if (!b) return;
    var row = b.closest(".shelf").querySelector(".shelf-row");
    row.scrollBy({ left: (+b.dataset.dir) * row.clientWidth * 0.85, behavior: reduceMotion ? "auto" : "smooth" });
  });
  $("level").addEventListener("click", openBadges);
  $("pg-badges").addEventListener("click", openBadges);
  $("badges-close").addEventListener("click", function () { $("badges").close(); });
  $("badges").addEventListener("click", function (e) { if (e.target === $("badges")) $("badges").close(); });
  $("theme-btn").addEventListener("click", function (e) {
    var pop = $("theme-pop"); pop.hidden = !pop.hidden;
    $("theme-btn").setAttribute("aria-expanded", String(!pop.hidden));
    e.stopPropagation();
  });
  $("theme-pop").addEventListener("click", function (e) {
    var b = e.target.closest(".swatch"); if (!b) return;
    prof.ui.theme = b.dataset.theme; delete prof.look.color; save(); applyTheme(b.dataset.theme);
    if (window.FGFARewards) window.FGFARewards.apply();
    e.stopPropagation();
  });
  document.addEventListener("click", function (e) {
    if (!$("theme-pop").hidden && !e.target.closest(".theme-wrap")) { $("theme-pop").hidden = true; $("theme-btn").setAttribute("aria-expanded", "false"); }
  });
  // Cards lean toward the pointer.
  if (!coarse && !reduceMotion) {
    document.addEventListener("pointermove", function (e) {
      var c = e.target.closest && e.target.closest(".card");
      if (!c) return;
      var r = c.getBoundingClientRect();
      c.style.setProperty("--rx", (((e.clientY - r.top) / r.height) - 0.5) * -8 + "deg");
      c.style.setProperty("--ry", (((e.clientX - r.left) / r.width) - 0.5) * 10 + "deg");
      c.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
      c.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
    });
    document.addEventListener("pointerout", function (e) {
      var c = e.target.closest && e.target.closest(".card");
      if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
    });
  }
  $("feature-next").addEventListener("click", function () { pickIndex++; renderFeature(); });
  $("p-restart").addEventListener("click", function () { if (current) { loadFrame(); toast("Restarted " + current.title); } });
  $("p-full").addEventListener("click", function () {
    var box = $("frame-box");
    var req = box.requestFullscreen || box.webkitRequestFullscreen;
    if (!req) { toast("Fullscreen isn't available here"); return; }
    try {
      var p = req.call(box);
      if (p && p.catch) p.catch(function () { toast("Fullscreen isn't available here"); });
    } catch (err) { toast("Fullscreen isn't available here"); }
  });
  document.addEventListener("fullscreenchange", function () { layout(); focusGame(); });
  window.addEventListener("resize", layout);
  renderFancy();
  // Blacklight: the carpet pattern behind the page glows around the cursor.
  {
    var lit = document.querySelector(".carpet.lit"), litX = 0, litY = 0, litQueued = false;
    ["pointermove", "pointerdown"].forEach(function (ev) { document.addEventListener(ev, function (e) {
      litX = e.clientX; litY = e.clientY;
      if (litQueued || current) return;
      litQueued = true;
      requestAnimationFrame(function () {
        litQueued = false;
        lit.style.setProperty("--cx", litX + "px"); lit.style.setProperty("--cy", litY + "px"); lit.classList.add("on");
      });
    }, { passive: true }); });
  }
  window.addEventListener("hashchange", route);
  // Player counts load after the page; redraw the cards once they arrive.
  function loadPlayers() {
    if (!window.FGFAStats) return;
    window.FGFAStats.snapshot().then(function (d) {
      PLAYERS = d.players; HOT = d.hot || null;
      if (!current && !$("lobby").hidden) { renderGrid(); renderShelves(); }
    }).catch(function () {});
  }
  window.FGFAApp = {
    isMax: function () { return !!prof.vault; },
    goInfinite: function () { prof.infinity = true; save(); renderLobby(); confetti(); setTimeout(confetti, 600); setTimeout(confetti, 1200); toast("∞ Level Infinity"); },
    maxOut: function () { prof.vault = true; save(); checkBadges(); confetti(); setTimeout(confetti, 700); toast("🗝️ The vault is open. You're max level!"); }
  };
  // stats.js loads after this file, so wait for the page to finish parsing.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadPlayers); else loadPlayers();
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    var typing = isTyping(t);
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    // While a game is open and focus has slipped out of it (say, after clicking a toolbar button),
    // game keys must not scroll the page or press that button. Hand focus back to the game instead.
    if (current && SCROLL_KEYS[e.key]) { e.preventDefault(); focusGame(); return; }
    if (!current && !$("web").hidden) return; // the Web page has its own shortcuts
    if (!current) {
      if (e.key === "/") { e.preventDefault(); $("q").focus(); }
      else if (e.key === "r" || e.key === "R") randomGame();
    } else if (e.key === "Escape" && !document.fullscreenElement) {
      location.hash = "";
    }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) save(); });
  window.addEventListener("pagehide", save);

  // Install as an app (Chrome/Edge show this when the site qualifies as a PWA).
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); deferredInstall = e; $("install").hidden = false;
  });
  $("install").addEventListener("click", function () {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall = null; $("install").hidden = true;
  });

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }

  $("q").placeholder = "Search " + GAMES.length + " games";
  renderThemes();
  if (window.FGFARewards) {
    window.FGFARewards.start({
      level: function () { return levelNow(stats()).lvl; }, look: function () { return prof.look; }, save: save, accent: accent, confetti: confetti,
      theme: function (id) { prof.ui.theme = id; }, themeId: function () { return prof.ui.theme; }, playing: function () { return !!current; }
    });
    rewardsOn = true;
  }
  renderLobby();
  checkBadges();
  route();
})();
