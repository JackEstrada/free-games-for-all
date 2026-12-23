/* Level rewards: one small thing to unlock at every level, and a full arcade skin every ten levels (plus 99 and Infinity).
 * This file holds the list, the Rewards window, and the effects: cursor trails, click bursts, confetti shapes and the
 * drifting particles of a skin. app.js owns the profile and calls start() once it's loaded.
 */
window.FGFARewards = (function () {
  "use strict";
  var KINDS = { skin: "Arcade skin", title: "Title", color: "Color", pop: "Click effect", trail: "Cursor trail", ring: "Badge ring", carpet: "Carpet", confetti: "Confetti" };
  // One list per kind, easiest first. Levels take the next item from each kind in turn.
  var SMALL = {
    title: ["Coin Dropper", "Button Masher", "High Scorer", "Combo Kid", "Speedrunner", "Boss Slayer", "Token Tycoon", "Night Shift", "Joystick Jedi", "Glitch Hunter", "Arcade Royalty", "Living Legend", "Final Boss"],
    color: [["Mint", "#7df0b2"], ["Tangerine", "#ff9152"], ["Lemon", "#ffe45c"], ["Coral", "#ff8276"], ["Ice", "#a8ecff"], ["Orchid", "#e59bff"], ["Peach", "#ffc09f"], ["Electric blue", "#5ea2ff"], ["Hot magenta", "#ff62d2"], ["Toxic", "#d4ff3f"], ["Silver", "#dfe5f2"], ["Rose gold", "#f5b5a8"], ["Pure white", "#ffffff"]],
    pop: [["Sparks", "✦", "#ffd36b"], ["Hearts", "❤"], ["Bubbles", "●", "#8fdcff"], ["Stars", "⭐"], ["Notes", "♪", "#ff9be0"], ["Flowers", "🌸"], ["Coins", "🪙"], ["Pow", "💥"], ["Dice", "🎲"], ["Ghosts", "👻"], ["Pizza", "🍕"], ["Diamonds", "💎"], ["Crowns", "👑"]],
    trail: [["Stardust", "✦", "#ffe9a8"], ["Bubble trail", "●", "#7fd6ff"], ["Pixels", "■", "#6df0c8"], ["Embers", "●", "#ff8a3d"], ["Snow", "❄", "#d8f3ff"], ["Petals", "🌸"], ["Paw prints", "🐾"], ["Fireflies", "●", "#d9ff66"], ["Music", "♫", "#d59bff"], ["Butterflies", "🦋"], ["Bolts", "⚡"], ["Comet", "✹", "#9fe8ff"], ["Rainbow", "●", "rainbow"]],
    ring: [["Bronze ring", "#c98146", "#ffd0a1"], ["Copper wire", "#ff8f5a", "#5b2a14", 1], ["Silver ring", "#8f9bb5", "#ffffff"], ["Bubblegum ring", "#ff7ab0", "#ffd7e8"], ["Neon tube", "#4de2cf", "#0f5f58", 1], ["Gold ring", "#d99a1c", "#fff0a8"], ["Toxic ring", "#a6f05a", "#2f5c06", 1], ["Sapphire ring", "#2e6bff", "#b6d4ff"], ["Ruby ring", "#ff3357", "#ffb3c0"], ["Plasma ring", "#b04dff", "#4de2ff", 1], ["Emerald ring", "#12b76a", "#b8ffd9"], ["Solar ring", "#ff5a1f", "#fff27a", 1]],
    carpet: [["Sunset carpet", 150], ["Forest carpet", -50], ["Berry carpet", 110], ["Ocean carpet", 40], ["Citrus carpet", -110], ["Plum carpet", 80], ["Flamingo carpet", 175], ["Meadow carpet", -75], ["Moonlight carpet", 20, 0.15], ["Lava carpet", -155, 2], ["Mint carpet", -20, 1.8], ["Electric carpet", 60, 2.4]],
    confetti: [["Star shower", "⭐"], ["Heart rain", "❤️"], ["Candy drop", "🍬"], ["Balloons", "🎈"], ["Game night", "🎮"], ["Fruit salad", "🍉"], ["Party poppers", "🎉"], ["Aliens", "👾"], ["Pineapples", "🍍"], ["Rockets", "🚀"], ["Money rain", "💸"], ["Trophies", "🏆"]]
  };
  // bg, panel, input, line, muted text, accent, carpet turn, then what drifts by: [glyph, colors, count, vx, vy, size, twinkle]
  var SKINS = [
    [10, "deep-sea", "Deep Sea", "🫧", ["#061a26", "#0b2838", "#12384d", "#1e5670", "#93bccd"], "#5fe3ff", 40, ["○", ["#8fe6ff", "#d9fbff"], 26, 0.1, -0.6, 14]],
    [20, "lava-floor", "Lava Floor", "🌋", ["#1c0a08", "#2b110d", "#3d1a13", "#6b2b1c", "#d3a596"], "#ff8a3d", 190, ["●", ["#ff6a1f", "#ffc24a"], 36, 0.15, -0.9, 6]],
    [30, "candy-rush", "Candy Rush", "🍭", ["#260b22", "#391333", "#4d1d46", "#7d3271", "#dcaacf"], "#ff8fd0", 120, ["▬", ["#ff8fd0", "#8ff0ff", "#fff08f", "#a8ffb0"], 34, 0.1, 0.8, 11]],
    [40, "terminal", "Retro Terminal", "📟", ["#020f07", "#06190d", "#0b2615", "#155a2e", "#7fbf95"], "#4dff88", -60, ["1", ["#2fd96a"], 40, 0, 1.1, 15]],
    [50, "galaxy", "Galaxy", "🌌", ["#080818", "#111129", "#1b1b3d", "#34346e", "#a7a8d6"], "#a6b4ff", 70, ["✦", ["#ffffff", "#b9c6ff", "#ffd9f5"], 80, 0.06, 0.02, 9, 1]],
    [60, "vaporwave", "Vaporwave", "🌴", ["#1a0b33", "#291349", "#3a1d62", "#6b35a3", "#c5a8e8"], "#ff71ce", 130, ["▲", ["#01cdfe", "#ff71ce", "#fffb96"], 20, 0.25, -0.15, 13]],
    [70, "solid-gold", "Solid Gold", "🏆", ["#191204", "#271d08", "#382b0e", "#775b17", "#d6bf86"], "#ffd24a", -120, ["✦", ["#ffe78f", "#fff8d8"], 50, 0, 0.35, 12, 1]],
    [80, "blizzard", "Blizzard", "❄️", ["#0d1826", "#152438", "#20344d", "#3d5f85", "#b3c9e0"], "#bfe9ff", 30, ["❄", ["#ffffff", "#cfeeff"], 70, 0.7, 1.2, 13]],
    [90, "blackout", "Blackout", "🕶️", ["#030304", "#0b0b0e", "#151519", "#333340", "#9d9dac"], "#ff2e63", 160, ["|", ["#ff2e63", "#08d9d6"], 50, 0, 5, 16]],
    [99, "overload", "Overload", "⚡", ["#04101c", "#08192b", "#0f263f", "#1f5f8f", "#a5cfe8"], "#9ff4ff", 50, ["⚡", ["#9ff4ff", "#fff27a"], 34, 0.2, -1.6, 17, 1]],
    [Infinity, "singularity", "Singularity", "♾️", ["#07030f", "#110820", "#1d1033", "#4b2a86", "#c0add9"], "#ffffff", 0, ["●", ["rainbow"], 90, 0, 0, 5, 0, 1]]
  ];
  var LIST = [], order = ["title", "color", "pop", "trail", "ring", "carpet", "confetti"], used = {};
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  (function build() {
    var turn = 0;
    for (var lvl = 2; lvl <= 99; lvl++) {
      if (lvl % 10 === 0 || lvl === 99) continue;
      var kind = order[turn++ % order.length], n = used[kind] || 0, it = SMALL[kind][n]; used[kind] = n + 1;
      if (!it) continue;
      var name = kind === "title" ? it : it[0];
      LIST.push({ level: lvl, kind: kind, id: kind[0] + "-" + slug(name), name: name, data: it });
    }
    SKINS.forEach(function (s) { LIST.push({ level: s[0], kind: "skin", id: s[1], name: s[2], icon: s[3], data: s, big: true }); });
    LIST.sort(function (a, b) { return a.level === b.level ? 0 : a.level - b.level; });
  })();
  var byId = {}; LIST.forEach(function (r) { byId[r.id] = r; });

  var api = null, still = window.matchMedia("(prefers-reduced-motion: reduce)"), mouse = !window.matchMedia("(pointer: coarse)").matches;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function level() { var l = api.level(); return l === "∞" ? Infinity : l; }
  function has(r) { return !!r && level() >= r.level; }
  function worn(kind) { var r = byId[api.look()[kind]]; return has(r) ? r : null; }

  // ---------- Putting things on ----------
  function wear(r) {
    var look = api.look(), off = look[r.kind] === r.id;
    if (off) delete look[r.kind]; else look[r.kind] = r.id;
    if (r.kind === "skin" && !off) { delete look.color; delete look.carpet; api.theme(""); } // a skin brings its own color and carpet
    if (r.kind === "color") api.theme("");
    api.save(); apply();
    if (off) return;
    if (r.kind === "confetti") api.confetti();
    if (r.kind === "pop") burst(innerWidth / 2, innerHeight / 2);
  }
  function apply() {
    var root = document.documentElement.style, skin = worn("skin"), color = worn("color"), rug = worn("carpet"), ring = worn("ring"), title = worn("title");
    ["--bg", "--bg-2", "--bg-3", "--line", "--muted"].forEach(function (v, i) { if (skin) root.setProperty(v, skin.data[4][i]); else root.removeProperty(v); });
    if (skin) document.body.dataset.skin = skin.id; else delete document.body.dataset.skin;
    api.accent(color ? color.data[1] : skin && !api.themeId() ? skin.data[5] : null);
    var turn = rug ? rug.data[1] : skin ? skin.data[6] : null;
    if (turn === null) { root.removeProperty("--rug"); root.removeProperty("--rug-o"); }
    else { root.setProperty("--rug", "hue-rotate(" + turn + "deg) saturate(" + (rug && rug.data[2] || 1.2) + ")"); root.setProperty("--rug-o", ".1"); }
    document.body.classList.toggle("ringed", !!ring); document.body.classList.toggle("ring-spin", !!(ring && ring.data[3]));
    if (ring) { root.setProperty("--ring-a", ring.data[1]); root.setProperty("--ring-b", ring.data[2]); }
    $("pg-title").textContent = title ? title.name : ""; $("pg-title").hidden = !title;
    drift(skin); renderNext();
  }

  // ---------- Trails and click bursts: one canvas over the page that only runs while something is moving ----------
  var fx = null, fctx = null, bits = [], running = false, lastX = 0, lastY = 0, hue = 0;
  function paint(ctx, b, alpha) {
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha)); ctx.font = b.size + "px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
    ctx.fillStyle = b.color || "#fff"; ctx.fillText(b.glyph, b.x, b.y);
  }
  function add(item, x, y, spread, up) {
    if (bits.length > 110) return;
    var a = Math.random() * 6.283, v = Math.random() * spread;
    hue = (hue + 9) % 360;
    bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, glyph: item.data[1], color: item.data[2] === "rainbow" ? "hsl(" + hue + ",100%,65%)" : item.data[2], size: 11 + Math.random() * 9, life: 1, fade: spread > 2 ? 0.026 : 0.034 });
    if (!running) { running = true; requestAnimationFrame(step); }
  }
  function step() {
    if (fx.width !== innerWidth || fx.height !== innerHeight) { fx.width = innerWidth; fx.height = innerHeight; }
    fctx.clearRect(0, 0, fx.width, fx.height); fctx.textAlign = "center"; fctx.textBaseline = "middle";
    bits = bits.filter(function (b) { b.x += b.vx; b.y += b.vy; b.vy += 0.05; b.life -= b.fade; if (b.life <= 0) return false; paint(fctx, b, b.life); return true; });
    if (bits.length) requestAnimationFrame(step); else { running = false; fctx.clearRect(0, 0, fx.width, fx.height); }
  }
  function burst(x, y) { var p = worn("pop"); if (p && !still.matches) for (var i = 0; i < 10; i++) add(p, x, y, 4.2, 1.2); }

  // ---------- What drifts behind the page in a skin ----------
  var sky = null, sctx = null, flakes = [], drifting = null, skyOn = false, skyLast = 0;
  function drift(skin) {
    if (drifting === skin) return;
    drifting = skin; flakes = [];
    if (sctx) sctx.clearRect(0, 0, sky.width, sky.height);
    if (!skin) return;
    var d = skin.data[7];
    for (var i = 0; i < d[2]; i++) flakes.push({ x: Math.random(), y: Math.random(), k: 0.5 + Math.random(), p: Math.random() * 6.283, c: d[1][i % d[1].length] });
    wakeSky();
  }
  function skyRuns() { return drifting && !still.matches && !document.hidden && !document.body.classList.contains("playing"); }
  function wakeSky() { if (!skyOn && skyRuns()) { skyOn = true; requestAnimationFrame(skyStep); } }
  function skyStep(t) {
    if (!skyRuns()) { skyOn = false; return; }
    requestAnimationFrame(skyStep);
    if (t - skyLast < 40) return; skyLast = t; // 25 frames a second is enough for a backdrop
    var W = innerWidth, H = innerHeight, d = drifting.data[7];
    if (sky.width !== W || sky.height !== H) { sky.width = W; sky.height = H; }
    sctx.clearRect(0, 0, W, H); sctx.textAlign = "center"; sctx.textBaseline = "middle";
    flakes.forEach(function (f, i) {
      var x, y;
      if (d[7]) { // singularity: everything falls into the middle
        f.p += 0.012 / f.k; f.x -= 0.0016 * f.k; if (f.x < 0.02) f.x = 1;
        x = W / 2 + Math.cos(f.p + f.x * 5) * f.x * W * 0.62; y = H / 2 + Math.sin(f.p + f.x * 5) * f.x * H * 0.62;
      } else {
        f.x = (f.x + (d[3] * f.k + Math.sin(t / 1600 + f.p) * 0.12) * 1.8 / W + 1) % 1; f.y = (f.y + d[4] * f.k * 1.8 / H + 1) % 1; x = f.x * W; y = f.y * H;
      }
      paint(sctx, { glyph: drifting.id === "terminal" ? (Math.sin(t / 700 + f.p * 9) > 0 ? "1" : "0") : d[0], x: x, y: y, size: d[5] * (0.6 + f.k * 0.5), color: f.c === "rainbow" ? "hsl(" + (i * 23 + t / 30) % 360 + ",100%,68%)" : f.c }, d[6] ? 0.12 + 0.4 * Math.abs(Math.sin(t / 900 + f.p)) : 0.34);
    });
    sctx.globalAlpha = 1;
  }

  // ---------- Next reward (side panel), level-up card and the Rewards window ----------
  function preview(r) {
    var p = el("span", "rw-pic rw-" + r.kind), d = r.data;
    if (r.kind === "skin") { p.style.background = "linear-gradient(135deg," + d[4][2] + "," + d[4][0] + ")"; p.style.color = d[5]; p.style.borderColor = d[5]; p.textContent = r.icon; }
    else if (r.kind === "color") p.style.background = d[1];
    else if (r.kind === "ring") p.style.background = "conic-gradient(" + d[1] + "," + d[2] + "," + d[1] + "," + d[2] + "," + d[1] + ")";
    else if (r.kind === "carpet") p.style.filter = "hue-rotate(" + d[1] + "deg) saturate(" + (d[2] || 1.2) + ")";
    else if (r.kind === "title") p.textContent = "Aa";
    else { p.textContent = d[1]; if (d[2]) p.style.color = d[2] === "rainbow" ? "#ff7ab0" : d[2]; }
    return p;
  }
  function lvlName(n) { return n === Infinity ? "Level ∞" : "Level " + n; }
  function renderNext() {
    var box = $("pg-reward"), next = LIST.filter(function (r) { return !has(r) && r.level !== Infinity; })[0], fresh = LIST.filter(function (r) { return has(r) && r.level > (api.look().seen || 1); }).length;
    box.replaceChildren();
    if (next) { var t = el("div"); t.appendChild(el("b", null, next.name)); t.appendChild(el("span", null, KINDS[next.kind] + " at level " + next.level)); box.appendChild(preview(next)); box.appendChild(t); }
    else box.appendChild(el("b", null, "Every level reward unlocked."));
    $("rewards-new").hidden = !fresh; $("rewards-new").textContent = fresh + " new";
  }
  var cardTimer, waiting = null;
  function gained(from, to) { return LIST.filter(function (r) { return r.level > from && r.level <= to; }); }
  // Called on every level-up. Mid-game it waits until you're back in the lobby, so it never covers a game.
  function levelUp(from, to) { waiting = { from: waiting ? waiting.from : from, to: to }; showCard(); }
  function showCard() {
    if (!waiting || api.playing()) return;
    var got = gained(waiting.from, waiting.to), to = waiting.to; waiting = null;
    if (!got.length) return;
    var r = got.filter(function (x) { return x.big; }).pop() || got[got.length - 1], c = $("levelup"), t = el("div");
    t.appendChild(el("b", null, lvlName(to) + "!")); t.appendChild(el("span", null, "You unlocked " + r.name + (got.length > 1 ? " and " + (got.length - 1) + " more" : " (" + KINDS[r.kind].toLowerCase() + ")")));
    var use = el("button", "btn btn-primary", got.length > 1 ? "See rewards" : "Use it"), x = el("button", "icon-btn"); use.type = x.type = "button"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    use.onclick = function () { c.hidden = true; if (got.length > 1) open(); else { if (api.look()[r.kind] !== r.id) wear(r); api.look().seen = Math.min(99, to); api.save(); renderNext(); } };
    x.onclick = function () { c.hidden = true; };
    c.classList.toggle("big", !!r.big); c.replaceChildren(preview(r), t, use, x); c.hidden = false;
    clearTimeout(cardTimer); cardTimer = setTimeout(function () { c.hidden = true; }, 12000);
  }
  var filter = "all";
  function render() {
    var look = api.look(), seen = render.seen, open = LIST.filter(has).length, chips = $("rw-chips"), list = $("rw-list");
    $("rw-count").textContent = open + " of " + LIST.length + " unlocked";
    chips.replaceChildren.apply(chips, ["all"].concat(Object.keys(KINDS)).map(function (k) {
      var b = el("button", "chip", k === "all" ? "All" : KINDS[k]); b.type = "button"; b.dataset.kind = k; b.setAttribute("aria-pressed", String(filter === k)); return b;
    }));
    list.replaceChildren.apply(list, LIST.filter(function (r) { return filter === "all" || r.kind === filter; }).map(function (r) {
      var on = has(r), using = on && look[r.kind] === r.id, li = el("li"), b = el("button", "rw" + (r.big ? " rw-big" : "") + (on ? " on" : "")); b.type = "button"; b.dataset.id = r.id; b.disabled = !on; b.setAttribute("aria-pressed", String(using));
      var t = el("span", "rw-text"); t.appendChild(el("b", null, r.level === Infinity && !on ? "???" : r.name)); t.appendChild(el("small", null, KINDS[r.kind] + (r.big && r.level < 99 ? " + streak shield" : "")));
      b.appendChild(preview(r)); b.appendChild(t); b.appendChild(el("span", "rw-state", using ? "Using" : on ? (r.level > seen ? "New" : "Use") : r.level === Infinity ? "∞" : "Lv " + r.level));
      if (r.big) li.className = "wide"; li.appendChild(b); return li;
    }));
  }
  function open() {
    render.seen = api.look().seen || 1; render();
    api.look().seen = Math.min(99, level()); api.save(); renderNext();
    $("levelup").hidden = true; var d = $("rewards"); if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }
  function start(a) {
    api = a;
    fx = el("canvas", "fx"); fx.setAttribute("aria-hidden", "true"); document.body.appendChild(fx); fctx = fx.getContext("2d");
    sky = el("canvas", "sky"); document.querySelector(".bg").appendChild(sky); sctx = sky.getContext("2d");
    document.addEventListener("pointermove", function (e) {
      if (!mouse || still.matches || document.body.classList.contains("playing") || Math.hypot(e.clientX - lastX, e.clientY - lastY) < 16) return;
      lastX = e.clientX; lastY = e.clientY; var t = worn("trail"); if (t) add(t, lastX, lastY, 0.7, -0.2);
    }, { passive: true });
    document.addEventListener("pointerdown", function (e) { if (!document.body.classList.contains("playing")) burst(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("visibilitychange", wakeSky);
    $("pg-rewards").addEventListener("click", open);
    $("rewards-close").addEventListener("click", function () { $("rewards").close(); });
    $("rewards").addEventListener("click", function (e) {
      if (e.target === $("rewards")) return $("rewards").close();
      var c = e.target.closest("[data-kind]"), b = e.target.closest("[data-id]");
      if (c) { filter = c.dataset.kind; render(); $("rw-chips").querySelector('[data-kind="' + filter + '"]').focus(); }
      else if (b && has(byId[b.dataset.id])) { wear(byId[b.dataset.id]); render(); $("rw-list").querySelector('[data-id="' + b.dataset.id + '"]').focus(); }
    });
    apply();
  }
  return { start: start, apply: apply, refresh: function () { renderNext(); }, levelUp: levelUp, lobby: function () { showCard(); wakeSky(); renderNext(); }, confetti: function () { var r = api && worn("confetti"); return r ? r.data[1] : null; }, list: LIST };
})();
