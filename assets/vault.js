/* The Secret Vault: a scavenger hunt played on the site itself. Five numbers, one code, max level.
 * No answers live here. Finds are recognised by hash, and the code is checked with a deliberately slow
 * PBKDF2, so reading this file won't hand it to you. (Nice try, though. You're the right kind of person for it.)
 */
(function () {
  "use strict";
  var FINDS = {"keys":[6170509166133555,5],"search":[2496719872303886,3],"address":[196480539357163,0]};
  var OWNER = "50f6256d381588252935bc127cb9492664d108000cd3e41bf7114ce5b6d332ef"; // a 20-digit key: guessing it would take longer than the universe has been around
  var LOCK = "156c2df46b6abc1abc0943a634caa5033c00f079b1f039c7f469d7f3a3a17c70", ROUNDS = 400000;
  var GUESS_KEY = "fgfa:vault", MAX_WRONG = 5, WAIT_MS = 60000;
  function $(id) { return document.getElementById(id); }

  // cyrb53: a small, quick hash.
  function hash(str, seed) {
    var a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
    for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 4294967296 * (2097151 & b) + (a >>> 0);
  }
  // Returns the number hidden behind a find, or null when the input isn't it.
  function find(kind, input) {
    var f = FINDS[kind];
    return hash(input, 7) === f[0] ? (hash(input, 99) + f[1]) % 10 : null;
  }

  function reveal(n, label) {
    var old = document.querySelector(".vault-reveal"); if (old) old.remove();
    var box = document.createElement("div"); box.className = "vault-reveal"; box.setAttribute("role", "status");
    var b = document.createElement("b"); b.textContent = n;
    var p = document.createElement("p"); p.textContent = label + " Write it down.";
    box.append(b, p); document.body.appendChild(box);
    function close() { box.remove(); }
    box.addEventListener("click", close); setTimeout(close, 6000);
  }

  // ---------- Finds ----------
  var keys = [];
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || $("lobby").hidden || document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    keys.push(e.key.toLowerCase()); if (keys.length > 10) keys.shift();
    var n = find("keys", keys.join(" "));
    if (n != null) { keys = []; reveal(n, "Number II."); }
  });
  function search(q) {
    var n = find("search", q.toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/).pop());
    return n == null ? null : "There's a number carved into the side of it: " + n + ". That's number III. Write it down.";
  }
  function address(url) {
    var host; try { host = new URL(url).hostname; } catch (e) { return false; }
    var n = find("address", host);
    if (n == null) return false;
    reveal(n, "Number IV."); return true;
  }

  // The lamp over the door, while the clues are open.
  var lampTimer = null;
  var beat = [300, 300, 300, 900, 900];
  function lamp() {
    var el = $("vault-lamp"), steps = [], i = 0;
    beat.forEach(function (ms) { steps.push([1, ms], [0, 300]); });
    steps.push([0, 2800]);
    clearTimeout(lampTimer);
    (function tick() {
      if (!$("vault-dialog").open) { el.classList.remove("on"); return; }
      el.classList.toggle("on", !!steps[i][0]);
      lampTimer = setTimeout(tick, steps[i][1]); i = (i + 1) % steps.length;
    })();
  }

  // ---------- Entering the code ----------
  function slowHash(code) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("free-games-for-all vault"), iterations: ROUNDS }, k, 256);
    }).then(function (bits) { return Array.prototype.map.call(new Uint8Array(bits), function (x) { return x.toString(16).padStart(2, "0"); }).join(""); });
  }
  function guesses() { try { return JSON.parse(localStorage.getItem(GUESS_KEY)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
  function setGuesses(g) { try { localStorage.setItem(GUESS_KEY, JSON.stringify(g)); } catch (e) {} }
  function say(text, kind) { var m = $("vault-msg"); m.textContent = text; m.className = "vault-msg" + (kind ? " " + kind : ""); }

  function render() {
    var open = window.FGFAApp.isMax();
    $("vault").classList.toggle("open", open);
    $("vault-form").hidden = open; $("vault-clues").hidden = open;
    $("vault-title").textContent = open ? "Vault cracked" : "The Secret Vault";
    $("vault-sub").textContent = open ? "You found all five numbers. Max level is yours. Keep the code to yourself." : "Five numbers are hidden around this site. Find them all to max out your level.";
  }
  $("vault-code").addEventListener("input", function () { this.value = this.value.replace(/\D/g, "").slice(0, 5); });
  $("vault-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("vault-code").value, g = guesses(), left = Math.ceil((g.until - Date.now()) / 1000);
    if (left > 0) { say("The vault has jammed. Try again in " + left + (left === 1 ? " second." : " seconds."), "bad"); return; }
    if (!/^\d{5}$/.test(code)) { say("The code is exactly five digits.", "bad"); return; }
    if (!window.crypto || !crypto.subtle) { say("This browser can't open the vault. Try a newer one.", "bad"); return; }
    $("vault-go").disabled = true; say("Turning the dial…");
    slowHash(code).then(function (h) {
      if (h === LOCK) {
        setGuesses({ n: 0, until: 0 }); say("");
        window.FGFAApp.maxOut(); render();
        return;
      }
      g.n++; var jam = g.n >= MAX_WRONG;
      setGuesses(jam ? { n: 0, until: Date.now() + WAIT_MS } : g);
      say(jam ? "Wrong again, and now it's jammed. Give it a minute." : "Nothing. The vault doesn't budge.", "bad");
      var v = $("vault"); v.classList.remove("shake"); void v.offsetWidth; v.classList.add("shake");
    }).catch(function () { say("Something went wrong. Try again.", "bad"); }).then(function () { $("vault-go").disabled = false; });
  });
  $("vault-clues").addEventListener("click", function () { $("vault-dialog").showModal(); lamp(); });
  $("vault-close").addEventListener("click", function () { $("vault-dialog").close(); });
  $("vault-dialog").addEventListener("click", function (e) { if (e.target === this) this.close(); });

  // The owner's door. It isn't part of the hunt, and nothing on the site leads to it.
  var taps = [];
  $("pg-level").addEventListener("click", function () {
    var now = Date.now(); taps = taps.filter(function (t) { return now - t < 3000; }); taps.push(now);
    if (taps.length < 7) return;
    taps = []; askKey("");
  });
  function askKey(why) { $("owner-key").value = ""; $("owner-msg").textContent = why; $("owner-dialog").showModal(); }
  $("owner-key").addEventListener("input", function () { this.value = this.value.replace(/\D/g, "").slice(0, 20); });
  $("owner-form").addEventListener("submit", function (e) {
    e.preventDefault(); if (!window.crypto || !crypto.subtle) return;
    $("owner-msg").textContent = "…";
    slowHash($("owner-key").value).then(function (h) {
      if (h !== OWNER) { $("owner-msg").textContent = "No."; return; }
      return window.FGFALive.learn($("owner-key").value).then(function () { $("owner-dialog").close(); window.FGFAApp.goInfinite(); });
    });
  });
  $("owner-dialog").addEventListener("click", function (e) { if (e.target === this) this.close(); });

  window.FGFAVault = { search: search, address: address, askKey: askKey };
  render();
})();
