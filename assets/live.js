/* Live announcements: someone at Level Infinity writes a message and it appears for everyone on the site.
 * Messages travel through free public MQTT brokers, which anyone can write to, so every message is signed.
 * The signing key is made from the Infinity code; this file only holds the public half, enough to check a
 * signature but not to make one. Anything unsigned, altered, old or repeated is ignored.
 * Each message also goes out a second, slower way: saved as news.json in the owner's small "site-news" repo, which
 * GitHub Pages serves next to this site. Pages without a live connection check it every 12 seconds, so it needs nothing but the site.
 * The GitHub token for that lives only in the owner's browser and can only touch that one repo; messages are still
 * signed, so even a stolen token couldn't put words on the site.
 */
(function () {
  "use strict";
  var NEWS = new URL("/site-news/news.json", location.origin).href, REPO = "JackEstrada/site-news", TOKEN = "fgfa:newsToken", DAY = 24 * 3600000;
  try { if (window.top !== window && window.top.FGFALive) return; } catch (e) {} // the arcade around this frame shows them already
  var LOCAL = /^(localhost|127\.|fgfa\.test)/.test(location.hostname);
  var TOPIC = "fgfa-q7m2xk/live/1" + (LOCAL ? "-test" + location.port : ""); // tests never reach real visitors
  var BROKERS = [{ url: "wss://public.cloud.shiftr.io", user: "public" }, { url: "wss://broker.emqx.io:8084/mqtt" }];
  var PUBLIC = {"x":"kbJ1lMWTxEXZul_Ll4XD076Bm8cqB3k-zskZic0X-NM","y":"A3RqZ2gFGq53M0uZT08H5cl978rLyX9yD2duZiuf8us"};
  var KEY = "fgfa:broadcast", SEEN = "fgfa:liveSeen", FRESH = 5 * 60000, GAP = 8000, MAX = 160;
  var enc = new TextEncoder(), dec = new TextDecoder();

  // ---------- A tiny MQTT 3.1.1 client: connect, subscribe, publish ----------
  function str(t) { var b = enc.encode(t); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
  function packet(type, body) { var n = body.length, len = []; do { var d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d); } while (n); return new Uint8Array([type].concat(len, body)); }
  function dial(broker, onReady, onMessage, onClose) {
    var ws, ping, buf = new Uint8Array(0), done = false;
    function end() { if (done) return; done = true; clearInterval(ping); clearTimeout(slow); try { ws.close(); } catch (e) {} onClose(); }
    var slow = setTimeout(end, 9000);
    try { ws = new WebSocket(broker.url, "mqtt"); } catch (e) { setTimeout(end); return { send: function () {}, close: end }; }
    ws.binaryType = "arraybuffer";
    ws.onopen = function () { ws.send(packet(0x10, str("MQTT").concat([4, broker.user ? 0xc2 : 2, 0, 60], str("fgfa" + Math.random().toString(36).slice(2, 14)), broker.user ? str(broker.user).concat(str(broker.user)) : []))); };
    ws.onclose = ws.onerror = end;
    ws.onmessage = function (e) {
      var add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        var i = 1, n = 0, m = 1, b; if (buf.length < 2) return;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * m; m *= 128; } while (b & 128 && i < 5);
        if (n > 20000) { end(); return; } if (buf.length < i + n) return;
        var type = buf[0] >> 4, body = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (type === 2) { if (body[1]) { end(); return; } clearTimeout(slow); ping = setInterval(function () { if (ws.readyState === 1) ws.send(packet(0xc0, [])); }, 45000); onReady(); }
        if (type === 3) { var t = body[0] << 8 | body[1]; onMessage(dec.decode(body.slice(2 + t))); }
      }
    };
    return { close: end, subscribe: function () { ws.send(packet(0x82, [0, 1].concat(str(TOPIC), [0]))); }, publish: function (text) { ws.send(packet(0x31, str(TOPIC).concat(Array.from(enc.encode(text))))); } }; // 0x31: kept, so people arriving in the next few minutes see it too
  }

  // ---------- Signatures ----------
  var CURVE = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
  function b64(bytes) { return btoa(String.fromCharCode.apply(null, new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64(t) { return Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), function (c) { return c.charCodeAt(0); }); }
  function signed(m) { return enc.encode(JSON.stringify([TOPIC, m.id, m.t, m.name, m.text])); }
  function verify(m) { return crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: PUBLIC.x, y: PUBLIC.y }, CURVE, false, ["verify"]).then(function (k) { return crypto.subtle.verify(SIGN, k, unb64(m.sig), signed(m)); }); }
  function signer(d) { return crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: PUBLIC.x, y: PUBLIC.y, d: d }, CURVE, false, ["sign"]); }
  function savedKey() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  // Turns the Infinity code into this browser's signing key. The code itself is never stored.
  function learn(code) {
    return crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("free-games-for-all broadcast"), iterations: 400000 }, k, 256);
    }).then(function (bits) { var d = b64(bits); return signer(d).then(function () { try { localStorage.setItem(KEY, d); } catch (e) {} }); });
  }

  // ---------- Receiving ----------
  var queue = [], showing = null, lastSeen = 0;
  try { lastSeen = +localStorage.getItem(SEEN) || 0; } catch (e) {}
  function incoming(text, posted) {
    var m; try { m = JSON.parse(text); } catch (e) { return; }
    if (!m || typeof m.text !== "string" || typeof m.name !== "string" || typeof m.sig !== "string" || typeof m.t !== "number" || !m.text.trim() || m.text.length > MAX || m.name.length > 20) return;
    if (Date.now() - m.t > (posted ? DAY : FRESH) || m.t - Date.now() > FRESH || m.t <= lastSeen) return;
    verify(m).then(function (good) {
      if (!good || m.t <= lastSeen) return;
      lastSeen = m.t; try { localStorage.setItem(SEEN, String(m.t)); } catch (e) {}
      queue.push(m); if (!showing) next();
    }).catch(function () {});
  }
  function next() {
    var m = queue.shift(); if (!m) { showing = null; return; }
    var box = document.createElement("div"); box.className = "live-msg"; box.setAttribute("role", "status");
    var orb = document.createElement("span"); orb.className = "live-orb"; orb.textContent = "∞"; orb.setAttribute("aria-hidden", "true");
    var body = document.createElement("div"), who = document.createElement("b"), say = document.createElement("p"), x = document.createElement("button");
    who.textContent = m.name || "Level Infinity"; say.textContent = m.text; body.append(who, say);
    x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "Dismiss message"); x.tabIndex = -1;
    box.append(orb, body, x); showing = box;
    // while a game fills the screen, only things inside that element can be seen
    layer().appendChild(box);
    var t = setTimeout(close, 7000 + m.text.length * 55);
    function close() { clearTimeout(t); if (showing !== box) return; box.classList.add("bye"); setTimeout(function () { box.remove(); next(); }, 350); }
    x.addEventListener("mousedown", function (e) { e.preventDefault(); }); x.addEventListener("click", close);
  }

  function layer() { var full = document.fullscreenElement; return full && full.tagName !== "IFRAME" && full.tagName !== "CANVAS" ? full : document.body; }
  document.addEventListener("fullscreenchange", function () { if (showing) layer().appendChild(showing); });

  // ---------- Staying connected ----------
  var line = null, at = 0, wait = 3000, online = false; // online: live messages are getting through
  function listen() {
    var c = line = dial(BROKERS[at % BROKERS.length], function () { wait = 3000; online = true; c.subscribe(); }, incoming, function () {
      if (line !== c) return; line = null; online = false; at++;
      setTimeout(listen, wait + Math.random() * 2000); wait = Math.min(wait * 1.6, 90000);
    });
  }
  if (window.crypto && crypto.subtle && window.WebSocket) setTimeout(listen, 1200);

  function checkNews() {
    if (document.hidden) return;
    fetch(NEWS + "?t=" + Math.floor(Date.now() / 30000), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) { if (t) incoming(t, true); }).catch(function () {});
  }
  if (window.crypto && crypto.subtle) { setTimeout(checkNews, 2500); (function again() { setTimeout(function () { checkNews(); again(); }, (online ? 60000 : 12000) + Math.random() * 1500); })();
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkNews(); }); }

  // ---------- Sending (needs the key) ----------
  var lastSent = 0;
  function token() { try { return localStorage.getItem(TOKEN); } catch (e) { return null; } }
  function sendLive(data) {
    return new Promise(function (ok, fail) {
      var left = BROKERS.length;
      BROKERS.forEach(function (b) {
        var c = dial(b, function () { c.publish(data); ok("live"); setTimeout(function () { c.close(); }, 800); }, function () {}, function () { if (!--left) fail(new Error("live")); });
      });
    });
  }
  function post(data, again) {
    if (!token()) return Promise.reject(new Error("setup"));
    var url = "https://api.github.com/repos/" + REPO + "/contents/news.json", head = { Authorization: "Bearer " + token(), Accept: "application/vnd.github+json" };
    return fetch(url, { headers: head, cache: "no-store" }).then(function (r) {
      if (r.status === 401) throw new Error("expired"); if (r.status === 404) return {}; if (!r.ok) throw new Error("post"); return r.json();
    }, function () { throw new Error("post"); }).then(function (old) {
      return fetch(url, { method: "PUT", headers: head, body: JSON.stringify({ message: "New announcement", content: btoa(unescape(encodeURIComponent(data))), sha: old.sha }) });
    }).then(function (r) {
      if (r.ok) return "posted"; if (r.status === 409 && !again) return post(data, true);
      throw new Error(r.status === 401 || r.status === 403 || r.status === 404 ? "expired" : "post");
    });
  }
  // Sends both ways at once. Resolves with "live" as soon as the fast way works, else "posted".
  function send(name, text) {
    if (Date.now() - lastSent < GAP) return Promise.reject(new Error("Give people a few seconds to read the last one."));
    return seal(name, text).then(function (data) {
      var p = post(data); p.catch(function () {}); // only matters if the live way fails too
      var live = sendLive(data); live.catch(function () {});
      // Say "sent" as soon as it's true: live if that works within a moment, else as soon as it's saved to the site.
      return Promise.race([live, new Promise(function (ok) { p.then(function (h) { setTimeout(function () { ok(h); }, 1500); }, function () {}); }), Promise.allSettled([live, p]).then(function (r) { if (r[0].status === "rejected" && r[1].status === "rejected") throw r[1].reason; return new Promise(function () {}); })].map(function (q, i) { return i ? q : q.catch(function () { return new Promise(function () {}); }); })).then(function (how) { lastSent = Date.now(); incoming(data, true); return how; });
    });
  }
  // Signs a message and returns it as text, ready to go out either way.
  function seal(name, text) {
    var d = savedKey(); if (!d) return Promise.reject(new Error("key"));
    var m = { id: Math.random().toString(36).slice(2, 10), t: Date.now(), name: name.trim().slice(0, 20), text: text.replace(/\s+/g, " ").trim().slice(0, MAX) };
    return signer(d).then(function (k) { return crypto.subtle.sign(SIGN, k, signed(m)); }).then(function (sig) {
      m.sig = b64(sig); return verify(m);
    }).then(function (good) {
      if (!good) { try { localStorage.removeItem(KEY); } catch (e) {} throw new Error("key"); }
      return JSON.stringify(m);
    });
  }

  var dlg = document.getElementById("cast-dialog");
  if (dlg) {
    var $ = function (id) { return document.getElementById(id); };
    var open = function () {
      if (!savedKey()) { window.FGFAVault.askKey("Enter your Infinity code once to turn on messages in this browser."); return; }
      $("cast-msg").textContent = ""; $("news-setup").hidden = true; $("news-open").textContent = token() ? "Backup sending is on. Change the token" : "Set up backup sending"; dlg.showModal(); $("cast-text").focus();
    };
    document.querySelectorAll(".cast-open").forEach(function (b) { b.addEventListener("click", open); });
    $("cast-close").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    try { $("cast-name").value = localStorage.getItem("fgfa:castName") || ""; } catch (e) {}
    var count = function () { $("cast-count").textContent = MAX - $("cast-text").value.length; };
    $("cast-text").addEventListener("input", count); count();
    $("cast-text").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("cast-form").requestSubmit(); } });
    $("news-form").addEventListener("submit", function (e) {
      e.preventDefault(); var t = $("news-token").value.trim();
      if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) { note("That doesn't look like a GitHub token. It starts with github_pat_", true); return; }
      try { localStorage.setItem(TOKEN, t); } catch (x) {}
      $("news-token").value = ""; $("news-setup").hidden = true; note("Saved. From now on, just hit send."); if ($("cast-text").value.trim()) $("cast-form").requestSubmit();
    });
    $("news-open").addEventListener("click", function () { $("news-setup").hidden = !$("news-setup").hidden; });
    function note(t, bad) { $("cast-msg").className = "vault-msg" + (bad ? " bad" : ""); $("cast-msg").textContent = t; }
    $("cast-form").addEventListener("submit", function (e) {
      e.preventDefault(); var name = $("cast-name").value, text = $("cast-text").value;
      if (!text.trim() || $("cast-go").disabled) return;
      try { localStorage.setItem("fgfa:castName", name); } catch (x) {}
      $("cast-go").disabled = true; $("cast-msg").className = "vault-msg"; $("cast-msg").textContent = "Sending…";
      send(name, text).then(function (how) {
        $("cast-text").value = ""; count();
        if (how === "live") dlg.close(); else note("Sent! It pops up for everyone in under a minute.");
      }, function (err) {
        if (err.message === "key") { dlg.close(); window.FGFAVault.askKey("Enter your Infinity code again to send messages."); return; }
        if (err.message === "setup" || err.message === "expired") {
          $("news-setup").hidden = false; note(err.message === "setup" ? "Live messages aren't available on this network. Do this one-time setup and your messages will go out through your site instead." : "GitHub didn't accept the token. It may have expired, or it isn't for the site-news repo. Make a new one.", true); return;
        }
        note(err.message === "post" ? "This network blocks both live messages and GitHub, so nothing can be sent from here." : err.message, true);
      }).then(function () { $("cast-go").disabled = false; });
    });
  }
  window.FGFALive = { learn: learn };
})();
