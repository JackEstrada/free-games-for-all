/* Doodle Rumors: an original draw-and-describe party game for this arcade.
 * One player hosts; everyone else connects straight to them (WebRTC, through PeerJS). The host's page runs the
 * game and passes every page along. PeerJS's free public server only introduces players to each other.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var PREFIX = "fgfa-doodle-", LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ", MAX_PLAYERS = 10, W = 800, H = 500;
  var TINTS = ["#ffc62e", "#7fe9ff", "#ff8fa3", "#9df09a", "#c9a8ff", "#ffa85c", "#8fb8ff", "#f4f06a", "#ffb3ea", "#7ff0cf"];
  var COLORS = ["#1f1a2b", "#8a8598", "#ffffff", "#e3263b", "#ff8a1f", "#ffd21f", "#25a94a", "#7ee05a", "#2f6bff", "#6fd3ff", "#8b3fd9", "#ff8cc6", "#8a5230", "#f2c79a"];
  var SIZES = [4, 10, 22, 46];
  var SPEEDS = { fast: [25, 45], normal: [45, 80], slow: [75, 140], off: [0, 0] };
  var EMOJI = ["😂", "😱", "🔥", "🎨", "👏"];

  // ---------- Small helpers ----------
  function store(k, v) { try { if (v === undefined) return localStorage.getItem("doodle:" + k); localStorage.setItem("doodle:" + k, v); } catch (e) {} return null; }
  function screen(id) { ["s-home", "s-lobby", "s-local", "s-pass", "s-turn", "s-show"].forEach(function (s) { $(s).hidden = s !== id; }); }
  function toast(t) { var b = $("toast"); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { b.hidden = true; }, 2600); }
  function rand(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rand(a.length)]; }
  function cleanText(t, max) { return String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, max); }
  var token = (function () { // identifies this tab, so a dropped player can get their seat back
    try { var t = sessionStorage.getItem("doodle:token"); if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("doodle:token", t); } return t; } catch (e) { return Math.random().toString(36).slice(2); }
  })();
  var IDEAS = {
    who: ["A nervous wizard", "Two very tall ducks", "My math teacher", "A haunted toaster", "The world's oldest baby", "A pirate with no boat", "Seven tiny cowboys", "A snowman in July", "A polite dinosaur", "An astronaut's grandma", "A sleepy superhero", "The king of frogs", "A robot in love", "An angry sandwich", "A shy volcano"],
    what: ["losing at chess to a pigeon", "stuck in a vending machine", "winning a dance battle", "hiding from a balloon", "baking a cake for a shark", "learning to ride a bike", "arguing with the moon", "driving a bathtub", "stealing the last slice of pizza", "getting a haircut from a lobster", "teaching cats to swim", "running late for a wedding", "selling socks to an octopus", "sneezing on a birthday cake", "escaping a bouncy castle"]
  };

  // ---------- Drawing: a list of operations, so pictures are small to send and can be replayed ----------
  // ["s", color, size, [x, y, x, y, ...]] is a stroke; ["f", color, x, y] fills an area.
  function cleanOps(ops) {
    if (!Array.isArray(ops)) return [];
    var left = 40000, out = [];
    ops.slice(0, 1500).forEach(function (o) {
      if (!Array.isArray(o) || !COLORS[o[1]]) return;
      if (o[0] === "f" && isFinite(o[2]) && isFinite(o[3])) out.push(["f", o[1], o[2] | 0, o[3] | 0]);
      if (o[0] === "s" && SIZES[o[2]] && Array.isArray(o[3]) && o[3].length >= 2 && left > 0) {
        var p = o[3].slice(0, left).map(function (n) { return n | 0; }); if (p.length % 2) p.pop(); left -= p.length; out.push(["s", o[1], o[2], p]);
      }
    });
    return out;
  }
  function context(c) { return c.getContext("2d", { willReadFrequently: true }); }
  function blank(ctx) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }
  function segment(ctx, o, from, to) { // draws points from..to of a stroke
    var p = o[3], r = SIZES[o[2]]; ctx.strokeStyle = ctx.fillStyle = COLORS[o[1]]; ctx.lineWidth = r; ctx.lineCap = ctx.lineJoin = "round";
    if (p.length === 2) { ctx.beginPath(); ctx.arc(p[0], p[1], r / 2, 0, 7); ctx.fill(); return; }
    ctx.beginPath(); ctx.moveTo(p[Math.max(0, from - 1) * 2], p[Math.max(0, from - 1) * 2 + 1]);
    for (var i = Math.max(1, from); i < to; i++) ctx.lineTo(p[i * 2], p[i * 2 + 1]);
    ctx.stroke();
  }
  function flood(ctx, o) {
    var x = o[2], y = o[3]; if (x < 0 || y < 0 || x >= W || y >= H) return;
    var img = ctx.getImageData(0, 0, W, H), d = img.data, c = parseInt(COLORS[o[1]].slice(1), 16), R = c >> 16, G = c >> 8 & 255, B = c & 255, s = (y * W + x) * 4, r = d[s], g = d[s + 1], b = d[s + 2];
    if (Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) < 6) return;
    var seen = new Uint8Array(W * H), stack = [y * W + x];
    while (stack.length) {
      var i = stack.pop(); if (seen[i]) continue; var k = i * 4;
      if (Math.abs(d[k] - r) + Math.abs(d[k + 1] - g) + Math.abs(d[k + 2] - b) > 130) continue;
      seen[i] = 1; d[k] = R; d[k + 1] = G; d[k + 2] = B; var X = i % W;
      if (X > 0) stack.push(i - 1); if (X < W - 1) stack.push(i + 1); if (i >= W) stack.push(i - W); if (i < W * (H - 1)) stack.push(i + W);
    }
    ctx.putImageData(img, 0, 0);
  }
  function apply(ctx, o) { if (o[0] === "f") flood(ctx, o); else segment(ctx, o, 0, o[3].length / 2); }
  function paint(ctx, ops) { blank(ctx); ops.forEach(function (o) { apply(ctx, o); }); }
  function replay(ctx, ops) { // redraws the picture stroke by stroke in about two seconds
    blank(ctx);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { paint(ctx, ops); return; }
    var total = ops.reduce(function (n, o) { return n + (o[0] === "s" ? o[3].length / 2 : 6); }, 0), rate = Math.max(1, total / 130), op = 0, at = 0;
    (function frame() {
      var budget = rate;
      while (budget > 0 && op < ops.length) {
        var o = ops[op];
        if (o[0] === "f") { flood(ctx, o); op++; budget -= 6; continue; }
        var n = o[3].length / 2, to = Math.min(n, Math.ceil(at + budget)); segment(ctx, o, at, to); budget -= to - at; at = to; if (at >= n) { op++; at = 0; }
      }
      if (op < ops.length) requestAnimationFrame(frame);
    })();
  }

  // ---------- Connection ----------
  var peer = null, link = null, isHost = false, room = "", leaving = false, retries = 0;
  function peerOptions() { // on a test machine, ?peer=9000 uses a local PeerJS server instead of the public one
    var m = /[?&]peer=(\d+)/.exec(location.search);
    return m && /^(localhost|127\.)/.test(location.hostname) ? { host: location.hostname, port: +m[1], path: "/", secure: false } : {};
  }
  function myName() { return cleanText($("name").value, 14); }
  function homeError(t) { screen("s-home"); $("home-err").textContent = t; $("create").disabled = false; $("join-form").querySelector("button").disabled = false; }
  function busy() { $("home-err").textContent = ""; $("create").disabled = true; $("join-form").querySelector("button").disabled = true; }
  function reset() { leaving = true; if (link) link.close(); if (peer) peer.destroy(); peer = link = null; isHost = false; G = null; clearInterval(clock); leaving = false; }
  var NET = "Couldn't connect. This network doesn't seem to allow online rooms. You can still play together on one device: use Pass it around below.";

  function createRoom() {
    solo = null;
    if (!myName()) { homeError("Type your name first."); $("name").focus(); return; }
    store("name", myName()); busy(); reset(); isHost = true;
    var tries = 0;
    (function open() {
      room = ""; for (var i = 0; i < 5; i++) room += pick(LETTERS);
      peer = new Peer(PREFIX + room, peerOptions());
      var slow = setTimeout(function () { // the free service sometimes doesn't answer; a fresh try usually gets through
        if (!peer || peer.open) return;
        if (tries++ < 2) { peer.destroy(); open(); } else { reset(); homeError(NET); }
      }, 6500);
      peer.on("open", function () { clearTimeout(slow); if (!G) { G = newGame(); addPlayer(token, myName(), null); lobby(); } });
      peer.on("connection", greet);
      peer.on("disconnected", function () { if (peer && !peer.destroyed && !leaving) setTimeout(function () { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
      peer.on("error", function (e) { if (e.type === "unavailable-id" && tries++ < 4 && !G) { clearTimeout(slow); peer.destroy(); open(); } else if (!G && e.type !== "network") { clearTimeout(slow); reset(); homeError(NET); } });
    })();
  }

  function joinRoom(code) {
    solo = null;
    code = cleanText(code, 5).toUpperCase();
    if (!myName()) { homeError("Type your name first."); $("name").focus(); return; }
    if (!/^[A-Z]{5}$/.test(code)) { homeError("Room codes are five letters."); $("code").focus(); return; }
    store("name", myName()); busy(); reset(); room = code;
    var inside = false, tries = 0, slow = null;
    function start() {
      peer = new Peer(peerOptions()); link = null;
      slow = setTimeout(function () { if (inside) return; if (tries++ < 2) { leaving = true; peer.destroy(); leaving = false; start(); } else { reset(); homeError(NET); } }, 8000);
      peer.on("open", function () { if (!link) dial(); });
      peer.on("error", function (e) {
        if (e.type === "peer-unavailable") { if (inside) { retries++; lost(); return; } clearTimeout(slow); reset(); homeError("No room with that code. Check it with the host."); }
        else if (!inside && e.type !== "network") { clearTimeout(slow); reset(); homeError(NET); }
      });
    }
    function dial() {
      var me = link = peer.connect(PREFIX + room, { reliable: true });
      if (inside) setTimeout(function () { if (me === link && heard === dialed) { link = null; me.close(); lost(); } }, 5000);
      link.on("open", function () { link.send({ t: "hello", token: token, name: myName() }); });
      var dialed = heard = Date.now();
      link.on("data", function (m) { heard = Date.now(); if (m && m.t === "hb") return; inside = true; clearTimeout(slow); retries = 0; receive(m); });
      link.on("close", function () { if (me === link && !leaving && inside) { link = null; lost(); } });
    }
    function lost() {
      if (retries++ < 3 && peer && !peer.destroyed) { toast("Connection dropped. Reconnecting…"); setTimeout(function () { if (!peer || peer.destroyed) return; if (peer.disconnected) peer.reconnect(); dial(); }, 1500 * retries); }
      else { reset(); homeError("The room closed, or the connection was lost."); }
    }
    start();
  }

  // Heartbeat: WebRTC can take half a minute to notice that someone's laptop died, so both sides say "still here"
  // every few seconds and give up on anyone who has been silent for 12.
  var heard = 0;
  setInterval(function () {
    var now = Date.now(), hb = { t: "hb" };
    if (isHost && G) G.players.concat(G.waiting).forEach(function (p) { var c = p.conn; if (!c || !c.open) return; if (now - c.heard > 12000) c.close(); else c.send(hb); });
    else if (link && link.open) { if (now - heard > 12000) link.close(); else link.send(hb); }
  }, 3000);
  window.addEventListener("pagehide", function () { leaving = true; if (peer) peer.destroy(); });

  // ---------- Host: runs the game ----------
  var G = null;
  function newGame() { return { players: [], waiting: [], phase: "lobby", speed: "normal", step: 0, seats: [], books: [], got: {}, show: [0, 0], timer: null }; }
  function addPlayer(tok, name, conn) { G.players.push({ token: tok, name: name || "Player", conn: conn, on: true, tint: TINTS.filter(function (t) { return !G.players.some(function (p) { return p.tint === t; }); })[0] || TINTS[0] }); }
  function sendTo(p, m) { if (!p.conn) { if (p.token === token) receive(m); } else if (p.on) try { p.conn.send(m); } catch (e) {} }
  function sendAll(m) { G.players.slice().forEach(function (p) { sendTo(p, m); }); }
  function faces(list) { return list.map(function (p) { return { name: p.name, tint: p.tint, host: p.token === token }; }); }
  function lobby() {
    G.phase = "lobby"; clearTimeout(G.timer);
    G.players = G.players.filter(function (p) { return p.on; });
    G.waiting.splice(0).forEach(function (w) { if (w.conn.open && G.players.length < MAX_PLAYERS) addPlayer(w.token, w.name, w.conn); });
    lobbyUpdate();
  }
  function lobbyUpdate() { G.players.forEach(function (p, i) { sendTo(p, { t: "lobby", room: room, players: faces(G.players), you: i }); }); }
  function greet(conn) {
    conn.heard = Date.now();
    conn.on("data", function (m) {
      if (!G || !m || typeof m !== "object") return;
      conn.heard = Date.now(); if (m.t === "hb") return;
      var p = G.players.filter(function (x) { return x.conn === conn; })[0];
      if (m.t === "hello" && !p) { seat(conn, String(m.token).slice(0, 40), cleanText(m.name, 14)); return; }
      if (p) fromPlayer(p, m);
    });
    conn.on("close", function () {
      if (!G) return;
      G.waiting = G.waiting.filter(function (w) { return w.conn !== conn; });
      var p = G.players.filter(function (x) { return x.conn === conn; })[0]; if (!p) return;
      p.on = false;
      if (G.phase === "lobby") { G.players.splice(G.players.indexOf(p), 1); lobbyUpdate(); } else if (G.phase === "turn") advanceIfDone();
    });
  }
  function seat(conn, tok, name) {
    var back = G.players.filter(function (x) { return x.token === tok && x.conn; })[0];
    if (back) { // same tab returning after a dropped connection
      back.conn = conn; back.on = true;
      if (G.phase === "lobby") lobbyUpdate(); else if (G.phase === "turn") dealTo(G.seats.indexOf(back)); else sendTo(back, showMsg(true));
      return;
    }
    if (G.players.length + G.waiting.length >= MAX_PLAYERS) { conn.send({ t: "bye", why: "That room is full." }); return; }
    if (G.phase !== "lobby") { G.waiting.push({ conn: conn, token: tok, name: name }); conn.send({ t: "hold" }); return; }
    addPlayer(tok, name, conn); lobbyUpdate();
  }
  function kick(i) { var p = G.players[i]; if (!p || !p.conn) return; sendTo(p, { t: "bye", why: "The host removed you from the room." }); G.players.splice(i, 1); setTimeout(function () { p.conn.close(); }, 300); lobbyUpdate(); }
  function startGame() {
    if (G.players.length < 2) return;
    G.seats = G.players.slice(); for (var i = G.seats.length - 1; i > 0; i--) { var j = rand(i + 1), s = G.seats[i]; G.seats[i] = G.seats[j]; G.seats[j] = s; }
    G.books = G.seats.map(function (p) { return { owner: p.name, pages: [] }; });
    G.phase = "turn"; G.step = 0; deal();
  }
  // On turn s, the player in seat i works on book (i - s), so every book visits everyone once.
  function bookOf(i) { var n = G.seats.length; return G.books[((i - G.step) % n + n) % n]; }
  function dealTo(i) {
    var p = G.seats[i]; if (!p) return;
    if (G.got[i]) { sendTo(p, { t: "progress", done: Object.keys(G.got).length, total: G.seats.length, mine: true }); return; }
    var prev = bookOf(i).pages[G.step - 1], secs = SPEEDS[G.speed][G.step % 2];
    if (secs) secs = Math.max(3, Math.round(secs - (Date.now() - G.began) / 1000));
    sendTo(p, { t: "turn", step: G.step, total: G.seats.length, secs: secs, of: SPEEDS[G.speed][G.step % 2], prev: prev ? { text: prev.text, ops: prev.ops } : null });
  }
  function deal() {
    G.got = {}; G.began = Date.now(); clearTimeout(G.timer);
    var step = G.step, secs = SPEEDS[G.speed][step % 2];
    if (secs) G.timer = setTimeout(function () { if (G && G.phase === "turn" && G.step === step) finishTurn(); }, (secs + 5) * 1000);
    G.seats.forEach(function (p, i) { dealTo(i); });
    advanceIfDone();
  }
  function advanceIfDone() {
    var open = G.seats.some(function (p, i) { return p.on && !G.got[i]; });
    if (open) sendAll({ t: "progress", done: Object.keys(G.got).length, total: G.seats.length }); else finishTurn();
  }
  function finishTurn() {
    clearTimeout(G.timer);
    if (!G.seats.some(function (p) { return p.on; })) return;
    G.seats.forEach(function (p, i) {
      var page = G.got[i] || {}, out = { by: p.name, tint: p.tint };
      if (G.step % 2) out.ops = cleanOps(page.ops); else out.text = cleanText(page.text, 110);
      bookOf(i).pages[G.step] = out;
    });
    G.step++;
    if (G.step < G.seats.length) { deal(); return; }
    G.phase = "show"; G.show = [0, 0]; sendAll(showMsg(true));
  }
  function showMsg(full) { return { t: "show", at: G.show, books: full ? G.books : null }; }
  function showNext() {
    var b = G.show[0], p = G.show[1];
    if (p < G.books[b].pages.length - 1) G.show = [b, p + 1]; else if (b < G.books.length - 1) G.show = [b + 1, 0]; else { lobby(); return; }
    sendAll(showMsg(false));
  }
  function fromPlayer(p, m) {
    if (m.t === "page" && G.phase === "turn" && m.step === G.step) {
      var i = G.seats.indexOf(p); if (i < 0 || G.got[i]) return;
      G.got[i] = { text: m.text, ops: m.ops }; advanceIfDone();
    }
    if (m.t === "react" && G.phase === "show" && EMOJI.indexOf(m.e) >= 0) sendAll({ t: "react", e: m.e, name: p.name });
  }
  function toHost(m) { if (isHost) { var me = G && G.players.filter(function (p) { return p.token === token; })[0]; if (me) fromPlayer(me, m); } else if (link && link.open) link.send(m); }

  // ---------- Everyone: what each message does on screen ----------
  var turn = null, clock = null, books = [], ops = [];
  function receive(m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "bye") { reset(); homeError(m.why); }
    else if (m.t === "hold") { screen("s-turn"); panel("waiting"); $("turn-step").textContent = "Room " + room; $("turn-done").textContent = ""; $("time").hidden = true; $("waiting").querySelector("h2").textContent = "You're in!"; $("waiting-text").textContent = "A game is already going. You'll join as soon as it ends."; }
    else if (m.t === "lobby") showLobby(m);
    else if (m.t === "turn") startTurn(m);
    else if (m.t === "progress") { $("turn-done").textContent = m.done + " of " + m.total + " done"; if (m.mine || (turn && turn.sent)) { screen("s-turn"); panel("waiting"); } }
    else if (m.t === "show") showPage(m);
    else if (m.t === "react") floatUp(m);
  }
  function face(p) { var d = el("i", "dot", (p.name || "?").charAt(0).toUpperCase()); d.style.background = p.tint; d.style.fontStyle = "normal"; return d; }
  function showLobby(m) {
    clearInterval(clock); turn = null; screen("s-lobby"); $("create").disabled = false; $("join-form").querySelector("button").disabled = false;
    $("room-code").textContent = m.room; var n = m.players.length;
    $("lobby-count").textContent = n === 1 ? "Just you so far" : n + " players";
    $("players").replaceChildren.apply($("players"), m.players.map(function (p, i) {
      var li = el("li"); li.append(face(p), el("span", "", p.name));
      if (p.host) li.append(el("small", "", "HOST")); else if (i === m.you) li.append(el("small", "", "YOU"));
      else if (isHost) { var k = el("button", "", "Remove"); k.type = "button"; k.setAttribute("aria-label", "Remove " + p.name); k.onclick = function () { kick(i); }; li.append(k); }
      return li;
    }));
    $("host-tools").hidden = !isHost; $("lobby-wait").hidden = isHost;
    $("start").disabled = n < 2; $("start").textContent = n < 2 ? "Need 2 players" : "Start";
  }
  function panel(id) { ["write", "draw", "waiting"].forEach(function (p) { $(p).hidden = p !== id; }); }
  function startTurn(m) {
    turn = m; turn.sent = false; screen("s-turn"); $("turn-step").textContent = "Turn " + (m.step + 1) + " of " + m.total; $("turn-done").textContent = "0 of " + m.total + " done";
    $("waiting").querySelector("h2").textContent = "Passed it on!"; $("waiting-text").textContent = "Waiting for everyone else to finish.";
    if (m.step % 2) {
      panel("draw"); $("draw-prompt").textContent = m.prev && m.prev.text ? m.prev.text : "They ran out of time. Draw anything you like!";
      ops = []; paint(pad, ops);
    } else {
      panel("write"); $("text").value = ""; var first = m.step === 0; $("look").hidden = first; $("idea").hidden = !first;
      $("write-lab").textContent = first ? "Start a rumor. Write something for a friend to draw." : "What is going on here?";
      $("text").placeholder = first ? "A shy volcano ordering soup" : "Describe what you see";
      if (!first) paint(context($("look")), cleanOps(m.prev && m.prev.ops));
      $("text").focus({ preventScroll: true });
    }
    clearInterval(clock); $("time").hidden = !m.secs; if (!m.secs) return;
    var end = Date.now() + m.secs * 1000;
    function tick() {
      var left = Math.max(0, (end - Date.now()) / 1000); $("time").querySelector("i").style.width = 100 * left / m.of + "%"; $("time").querySelector("b").textContent = Math.ceil(left); $("time").classList.toggle("low", left < 10);
      if (left <= 0) { clearInterval(clock); submit(); }
    }
    clock = setInterval(tick, 250); tick();
  }
  function submit() {
    if (!turn || turn.sent) return; turn.sent = true; endStroke(); panel("waiting"); $("time").hidden = true; clearInterval(clock);
    (solo ? keepPage : toHost)(turn.step % 2 ? { t: "page", step: turn.step, ops: ops } : { t: "page", step: turn.step, text: $("text").value });
  }

  // ---------- Everyone on one device ----------
  // One rumor goes around the circle. Small groups go around twice, so there's enough of it to fall apart.
  var solo = null;
  function nameField(v) { var i = el("input"); i.maxLength = 14; i.autocomplete = "off"; i.value = v || ""; i.placeholder = "Player " + ($("names").children.length + 1); i.setAttribute("aria-label", i.placeholder); $("names").append(i); return i; }
  function openLocal() {
    reset(); solo = null; screen("s-local"); $("local-err").textContent = "";
    if (!$("names").children.length) { var old = []; try { old = JSON.parse(store("circle")) || []; } catch (e) {} if (!old.length) old = [myName(), "", ""]; old.forEach(function (n) { nameField(cleanText(n, 14)); }); }
  }
  function startLocal() {
    var names = Array.prototype.map.call($("names").children, function (i) { return cleanText(i.value, 14); }).filter(Boolean);
    if (names.length < 2) { $("local-err").textContent = "Type at least two names."; return; }
    store("circle", JSON.stringify(names)); solo = { names: names, first: solo ? (solo.first + 1) % names.length : 0 }; newRumor();
  }
  function newRumor() { solo.pages = []; solo.turns = solo.names.length < 4 ? solo.names.length * 2 : solo.names.length; passOn(); }
  function whoseTurn(i) { return (solo.first + i) % solo.names.length; }
  function passOn() {
    var n = solo.pages.length;
    if (n === solo.turns) { screen("s-pass"); $("pass-from").textContent = "That's everyone!"; document.querySelector(".pass-to").hidden = true; $("pass-go").textContent = "Show us what happened"; return; }
    var who = solo.names[whoseTurn(n)]; screen("s-pass"); document.querySelector(".pass-to").hidden = false;
    $("pass-from").textContent = n ? "No peeking!" : "First up"; $("pass-name").textContent = who; $("pass-go").textContent = "I'm " + who + ", ready";
  }
  function passReady() {
    var n = solo.pages.length;
    if (n === solo.turns) { solo.at = 0; showPage({ at: [0, 0], books: [{ owner: solo.names[solo.first], pages: solo.pages }] }); return; }
    var prev = solo.pages[n - 1]; startTurn({ step: n, total: solo.turns, secs: 0, prev: prev || null }); $("turn-done").textContent = solo.names[whoseTurn(n)];
  }
  function keepPage(m) { var i = whoseTurn(m.step), p = { by: solo.names[i], tint: TINTS[i] }; if (m.ops) p.ops = cleanOps(m.ops); else p.text = cleanText(m.text, 110); solo.pages[m.step] = p; passOn(); }
  function soloNext() { if (solo.at < solo.pages.length - 1) showPage({ at: [0, ++solo.at] }); else { solo.first = (solo.first + 1) % solo.names.length; newRumor(); } }

  // ---------- Reveal ----------
  var at = [0, -1];
  function addPage(b, i, animate) {
    var pg = books[b].pages[i], row = el("div", "entry" + (pg.ops ? " pic" : "")), card = el("div", "card"); card.append(el("small", "", pg.by + (i === 0 ? " started it" : pg.ops ? " drew" : " saw")));
    if (pg.ops) { var c = el("canvas"); c.width = W; c.height = H; c.setAttribute("aria-label", "Drawing by " + pg.by); card.append(c); if (animate) replay(context(c), cleanOps(pg.ops)); else paint(context(c), cleanOps(pg.ops)); }
    else card.append(el("p", "", pg.text || "(ran out of time)"));
    row.append(face({ name: pg.by, tint: pg.tint }), card); $("book").append(row);
  }
  function showPage(m) {
    clearInterval(clock); turn = null; screen("s-show"); if (m.books) { books = m.books; at = [-1, -1]; }
    var b = m.at[0], p = m.at[1];
    if (b !== at[0]) { $("book").replaceChildren(); for (var i = 0; i < p; i++) addPage(b, i, false); }
    addPage(b, p, true); at = [b, p];
    requestAnimationFrame(function () { $("book").scrollTop = $("book").scrollHeight; });
    var endBook = p === books[b].pages.length - 1, last = endBook && b === books.length - 1;
    $("show-title").textContent = books[b].owner + "'s rumor"; $("show-count").textContent = (b + 1) + " of " + books.length;
    var mine = isHost || !!solo; $("next").hidden = !mine; $("next").textContent = last ? "Play again" : endBook ? "Next rumor" : "Next"; $("show-wait").textContent = mine ? "" : last ? "That's everyone!" : "The host turns the pages"; $("save").hidden = !endBook;
  }
  function floatUp(m) { var f = el("div", "float", m.e); f.append(el("small", "", m.name)); f.style.left = 8 + rand(80) + "%"; document.body.append(f); setTimeout(function () { f.remove(); }, 3200); }
  function saveBook() {
    var pages = books[at[0]].pages, c = el("canvas"), y = 90, hs = pages.map(function (p) { return p.ops ? 420 : 100; }); c.width = 640; c.height = y + hs.reduce(function (a, b) { return a + b; }, 0) + 20;
    var x = c.getContext("2d"); x.fillStyle = "#fffdf4"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#1f1a2b"; x.font = "28px Bungee, sans-serif"; x.fillText("Doodle Rumors", 30, 54);
    pages.forEach(function (p, i) {
      x.font = "700 14px Figtree, sans-serif"; x.fillText(p.by, 30, y + 16);
      if (p.ops) { var t = el("canvas"); t.width = W; t.height = H; paint(context(t), cleanOps(p.ops)); x.drawImage(t, 30, y + 26, 580, 362); x.lineWidth = 3; x.strokeStyle = "#1f1a2b"; x.strokeRect(30, y + 26, 580, 362); }
      else { x.font = "26px 'Patrick Hand', sans-serif"; var line = "", ly = y + 46; (p.text || "(ran out of time)").split(" ").forEach(function (w) { if (x.measureText(line + w).width > 575) { x.fillText(line, 30, ly); ly += 28; line = ""; } line += w + " "; }); x.fillText(line, 30, ly); }
      y += hs[i];
    });
    c.toBlob(function (blob) { var a = el("a"); a.href = URL.createObjectURL(blob); a.download = "doodle-rumor.png"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); });
  }

  // ---------- Drawing pad ----------
  var pad = context($("pad")), color = 0, size = 1, filling = false, stroke = null;
  function point(e) { var r = $("pad").getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * W), Math.round((e.clientY - r.top) / r.height * H)]; }
  function endStroke() { stroke = null; }
  $("pad").addEventListener("pointerdown", function (e) {
    if (e.button > 0) return; e.preventDefault(); var p = point(e);
    if (filling) { var f = ["f", color, p[0], p[1]]; ops.push(f); flood(pad, f); return; }
    try { $("pad").setPointerCapture(e.pointerId); } catch (x) {}
    stroke = ["s", color, size, p]; stroke.id = e.pointerId; ops.push(stroke); segment(pad, stroke, 0, 1);
  });
  $("pad").addEventListener("pointermove", function (e) {
    if (!stroke || e.pointerId !== stroke.id) return;
    (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (v) {
      var p = point(v), a = stroke[3], n = a.length; if (Math.abs(a[n - 2] - p[0]) + Math.abs(a[n - 1] - p[1]) < 3) return;
      a.push(p[0], p[1]); segment(pad, stroke, a.length / 2 - 1, a.length / 2);
    });
  });
  ["pointerup", "pointercancel"].forEach(function (ev) { $("pad").addEventListener(ev, endStroke); });
  function undo() { endStroke(); ops.pop(); paint(pad, ops); }
  function press(wrap, i) { Array.prototype.forEach.call(wrap.children, function (b, k) { b.setAttribute("aria-pressed", String(k === i)); }); }
  var NAMES = ["black", "gray", "white (eraser)", "red", "orange", "yellow", "green", "lime", "blue", "sky blue", "purple", "pink", "brown", "tan"];
  COLORS.forEach(function (c, i) { var b = el("button"); b.type = "button"; b.style.background = c; b.title = NAMES[i]; b.setAttribute("aria-label", NAMES[i]); b.onclick = function () { color = i; press($("colors"), i); }; $("colors").append(b); });
  SIZES.forEach(function (s, i) { var b = el("button"), d = el("i"); d.style.width = d.style.height = [5, 10, 16, 24][i] + "px"; b.type = "button"; b.setAttribute("aria-label", "Brush size " + (i + 1)); b.append(d); b.onclick = function () { size = i; press($("sizes"), i); }; $("sizes").append(b); });
  press($("colors"), color); press($("sizes"), size);

  // ---------- Buttons ----------
  $("fill").onclick = function () { filling = !filling; this.setAttribute("aria-pressed", String(filling)); };
  $("undo").onclick = undo; $("clear").onclick = function () { ops = []; paint(pad, ops); };
  document.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !$("s-turn").hidden && !$("draw").hidden) { e.preventDefault(); undo(); } });
  $("draw-done").onclick = submit;
  $("write").onsubmit = function (e) { e.preventDefault(); if (!cleanText($("text").value, 110)) { toast("Write something first."); return; } submit(); };
  $("text").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("write").requestSubmit(); } });
  $("idea").onclick = function () { $("text").value = pick(IDEAS.who) + " " + pick(IDEAS.what); };
  $("create").onclick = createRoom; $("join-form").onsubmit = function (e) { e.preventDefault(); joinRoom($("code").value); };
  $("speed").onchange = function () { if (G) G.speed = this.value; };
  $("start").onclick = function () { G.speed = $("speed").value; startGame(); };
  $("leave").onclick = function () { reset(); homeError(""); };
  $("next").onclick = function () { if (solo) soloNext(); else showNext(); };
  $("local").onclick = openLocal; $("add-name").onclick = function () { if ($("names").children.length < 10) nameField().focus(); };
  $("local-form").onsubmit = function (e) { e.preventDefault(); startLocal(); }; $("local-back").onclick = function () { solo = null; homeError(""); }; $("pass-go").onclick = passReady; $("save").onclick = saveBook;
  $("copy").onclick = function () {
    var url = location.origin + location.pathname + "?room=" + room;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast("Invite link copied."); }, function () { toast("Room code: " + room); });
  };
  EMOJI.forEach(function (e) { var b = el("button", "", e), hot = 0; b.type = "button"; b.setAttribute("aria-label", "React " + e); b.onclick = function () { if (Date.now() - hot < 400) return; hot = Date.now(); if (solo) floatUp({ e: e, name: "" }); else toHost({ t: "react", e: e }); }; $("react").append(b); });
  window.addEventListener("beforeunload", function (e) { if (isHost && G && G.players.length > 1) { e.preventDefault(); e.returnValue = ""; } });

  $("local").disabled = $("create").disabled = $("join-form").querySelector("button").disabled = false; // off until everything has loaded
  if (!$("name").value) $("name").value = store("name") || ""; // keep anything typed while this was loading
  var invite = /[?&]room=([a-z]{5})/i.exec(location.search); if (invite && !$("code").value) { $("code").value = invite[1].toUpperCase(); }
  if (document.activeElement === document.body) ($("name").value ? $("code") : $("name")).focus({ preventScroll: true });
})();
