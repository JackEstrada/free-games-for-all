/* Web: a start page inside the arcade. One bar takes a web address or a DuckDuckGo search; sites and
 * searches open in a real browser tab (most sites refuse to be shown inside another page). Shortcuts,
 * bookmarks and history are kept in this browser under one localStorage key, so save files include them.
 */
(function () {
  "use strict";
  var KEY = "fgfa:web";
  var HISTORY_MAX = 200;
  var DEFAULT_SHORTCUTS = [
    { name: "DuckDuckGo", url: "https://duckduckgo.com/" },
    { name: "Wikipedia", url: "https://en.wikipedia.org/" },
    { name: "Khan Academy", url: "https://www.khanacademy.org/" },
    { name: "Desmos", url: "https://www.desmos.com/calculator" },
    { name: "Scratch", url: "https://scratch.mit.edu/" },
    { name: "Google Docs", url: "https://docs.google.com/" },
    { name: "YouTube", url: "https://www.youtube.com/" },
    { name: "GitHub", url: "https://github.com/" }
  ];

  function $(id) { return document.getElementById(id); }
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  // ---------- Storage ----------
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!d || typeof d !== "object") d = {};
    return {
      shortcuts: Array.isArray(d.shortcuts) ? d.shortcuts : DEFAULT_SHORTCUTS.slice(),
      bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks : [],
      history: Array.isArray(d.history) ? d.history : [],
      newTab: d.newTab !== false
    };
  }
  var st = load();
  function save() { if (window.__fgfaRestoring) return; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  // ---------- Address or search? ----------
  var DOMAIN = /^(localhost|(\d{1,3}\.){3}\d{1,3}|([a-z0-9-]+\.)+[a-z]{2,})(:\d+)?([\/?#].*)?$/i;
  function resolve(raw) {
    var q = (raw || "").trim();
    if (!q) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(q) && !/^https?:\/\//i.test(q) && !DOMAIN.test(q)) {
      // Any other scheme (javascript:, data:, file:...) is treated as words to search for, never opened.
      return { kind: "search", url: searchUrl(q), label: q };
    }
    if (/^https?:\/\//i.test(q)) {
      try { var u = new URL(q); return { kind: "site", url: u.href, label: u.href }; } catch (e) {}
    }
    if (!/\s/.test(q) && DOMAIN.test(q)) {
      try { var v = new URL("https://" + q); return { kind: "site", url: v.href, label: q }; } catch (e) {}
    }
    return { kind: "search", url: searchUrl(q), label: q };
  }
  function searchUrl(q) { return "https://duckduckgo.com/?q=" + encodeURIComponent(q); }
  function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; } }
  function favicon(url) { var hst = hostOf(url); return hst ? "https://icons.duckduckgo.com/ip3/" + hst + ".ico" : ""; }

  // ---------- Opening ----------
  function open(target, opts) {
    if (!target) return;
    st.history.unshift({ kind: target.kind, url: target.url, label: target.label, t: Date.now() });
    if (st.history.length > HISTORY_MAX) st.history.length = HISTORY_MAX;
    save();
    renderHistory();
    var newTab = opts && "newTab" in opts ? opts.newTab : st.newTab;
    if (newTab) {
      var a = document.createElement("a");
      a.href = target.url; a.target = "_blank"; a.rel = "noopener noreferrer";
      document.body.appendChild(a); a.click(); a.remove();
    } else {
      location.href = target.url;
    }
  }
  function go(raw) { var r = resolve(raw); if (r) { hideSuggest(); open(r); $("web-q").value = ""; } }

  // ---------- Suggestions ----------
  var sugItems = [], sugActive = -1;
  function suggestions(q) {
    var out = [], seen = {}, lq = q.toLowerCase();
    function add(item) { if (!seen[item.url]) { seen[item.url] = 1; out.push(item); } }
    var r = resolve(q);
    if (r && r.kind === "site") add({ kind: "site", url: r.url, label: r.label, note: "Go to site" });
    add({ kind: "search", url: searchUrl(q), label: q, note: "Search DuckDuckGo" });
    function match(x) { return (x.name || x.label || "").toLowerCase().indexOf(lq) !== -1 || x.url.toLowerCase().indexOf(lq) !== -1; }
    st.bookmarks.filter(match).slice(0, 3).forEach(function (b) { add({ kind: "site", url: b.url, label: b.name, note: "Bookmark" }); });
    st.shortcuts.filter(match).slice(0, 2).forEach(function (s) { add({ kind: "site", url: s.url, label: s.name, note: "Shortcut" }); });
    st.history.filter(match).slice(0, 4).forEach(function (x) { add({ kind: x.kind, url: x.url, label: x.label, note: x.kind === "search" ? "Searched before" : "Visited" }); });
    return out.slice(0, 7);
  }
  function showSuggest() {
    var q = $("web-q").value.trim(), ul = $("web-suggest");
    if (!q) { hideSuggest(); return; }
    sugItems = suggestions(q); sugActive = -1;
    var frag = document.createDocumentFragment();
    sugItems.forEach(function (it, i) {
      var li = h("li", "web-sug"); li.id = "web-sug-" + i; li.setAttribute("role", "option"); li.dataset.i = i;
      li.appendChild(iconFor(it.kind === "search" ? null : it.url, it.kind === "search"));
      var t = h("span", "web-sug-text"); t.appendChild(h("b", null, it.label)); t.appendChild(h("small", null, it.kind === "search" ? it.note : it.note + " · " + hostOf(it.url)));
      li.appendChild(t); frag.appendChild(li);
    });
    ul.replaceChildren(frag);
    ul.hidden = !sugItems.length;
    $("web-q").setAttribute("aria-expanded", String(!ul.hidden));
  }
  function hideSuggest() { $("web-suggest").hidden = true; $("web-q").setAttribute("aria-expanded", "false"); $("web-q").removeAttribute("aria-activedescendant"); sugActive = -1; }
  function moveSuggest(d) {
    if ($("web-suggest").hidden || !sugItems.length) return;
    sugActive = (sugActive + d + sugItems.length) % sugItems.length;
    Array.prototype.forEach.call($("web-suggest").children, function (li, i) { li.setAttribute("aria-selected", String(i === sugActive)); });
    $("web-q").setAttribute("aria-activedescendant", "web-sug-" + sugActive);
  }

  // ---------- Icons ----------
  var SEARCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
  function iconFor(url, isSearch) {
    var box = h("span", "web-ico");
    if (isSearch || !url) { box.innerHTML = SEARCH_SVG; box.classList.add("web-ico-search"); return box; }
    var letter = (hostOf(url)[0] || "?").toUpperCase();
    box.textContent = letter;
    var img = new Image(); img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
    img.onload = function () { if (img.naturalWidth > 1) { box.textContent = ""; box.appendChild(img); } };
    img.src = favicon(url);
    return box;
  }

  // ---------- Shortcuts ----------
  var editing = false;
  function renderShortcuts() {
    var wrap = $("web-tiles"), frag = document.createDocumentFragment();
    st.shortcuts.forEach(function (s, i) {
      var tile = h("div", "web-tile");
      var a = h("a", "web-tile-link"); a.href = s.url; a.dataset.i = i; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.appendChild(iconFor(s.url)); a.appendChild(h("span", "web-tile-name", s.name));
      tile.appendChild(a);
      if (editing) {
        var x = h("button", "web-tile-remove"); x.type = "button"; x.dataset.remove = i; x.setAttribute("aria-label", "Remove " + s.name);
        x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        tile.appendChild(x);
      }
      frag.appendChild(tile);
    });
    if (editing) {
      var add = h("button", "web-tile web-tile-add"); add.type = "button"; add.id = "web-sc-add";
      add.innerHTML = '<span class="web-ico web-ico-search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span><span class="web-tile-name">Add</span>';
      frag.appendChild(add);
    }
    wrap.replaceChildren(frag);
    wrap.classList.toggle("editing", editing);
    $("web-sc-edit").textContent = editing ? "Done" : "Edit";
    $("web-sc-edit").setAttribute("aria-pressed", String(editing));
    $("web-sc-reset").hidden = !editing;
  }

  // ---------- Bookmarks & history ----------
  function isBookmarked(url) { return st.bookmarks.some(function (b) { return b.url === url; }); }
  function syncStar() {
    var r = resolve($("web-q").value), on = !!(r && r.kind === "site" && isBookmarked(r.url));
    $("web-star").setAttribute("aria-pressed", String(on));
    $("web-star").setAttribute("aria-label", on ? "Remove bookmark" : "Bookmark this address");
  }
  function listRow(item, opts) {
    var li = h("li", "web-row");
    var a = h("a", "web-row-link"); a.href = item.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    if (opts.open) a.dataset.open = opts.open;
    a.appendChild(iconFor(item.kind === "search" ? null : item.url, item.kind === "search"));
    var t = h("span", "web-row-text"); t.appendChild(h("b", null, opts.title)); t.appendChild(h("small", null, opts.sub)); a.appendChild(t);
    li.appendChild(a);
    var x = h("button", "icon-btn web-row-remove"); x.type = "button"; x.dataset[opts.kindKey] = opts.index; x.setAttribute("aria-label", "Remove " + opts.title);
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    li.appendChild(x);
    return li;
  }
  function renderBookmarks() {
    var ul = $("web-bookmarks"), frag = document.createDocumentFragment();
    st.bookmarks.forEach(function (b, i) { frag.appendChild(listRow({ kind: "site", url: b.url }, { title: b.name, sub: hostOf(b.url), kindKey: "bm", index: i, open: "bm" })); });
    ul.replaceChildren(frag);
    $("web-bm-empty").hidden = st.bookmarks.length > 0;
  }
  function when(t) {
    var d = new Date(t), now = new Date();
    var time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return "Today " + time;
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday " + time;
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  function renderHistory() {
    var ul = $("web-history"), frag = document.createDocumentFragment();
    st.history.slice(0, 40).forEach(function (x, i) {
      frag.appendChild(listRow(x, { title: x.kind === "search" ? "“" + x.label + "”" : x.label, sub: (x.kind === "search" ? "Search · " : hostOf(x.url) + " · ") + when(x.t), kindKey: "hist", index: i, open: "hist" }));
    });
    ul.replaceChildren(frag);
    $("web-hist-empty").hidden = st.history.length > 0;
    $("web-hist-clear").hidden = !st.history.length;
  }
  function toast(msg) {
    var t = $("toast"); if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  // ---------- Page wiring ----------
  function show() {
    renderShortcuts(); renderBookmarks(); renderHistory(); syncStar();
    $("web-newtab").checked = st.newTab;
    setTimeout(function () { $("web-q").focus(); }, 50);
  }

  function init() {
    if (!$("web") || init.done) return; init.done = true;
    var q = $("web-q");
    $("web-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (sugActive >= 0 && sugItems[sugActive]) { var it = sugItems[sugActive]; hideSuggest(); open({ kind: it.kind, url: it.url, label: it.label }); q.value = ""; syncStar(); return; }
      go(q.value); syncStar();
    });
    q.addEventListener("input", function () { showSuggest(); syncStar(); });
    q.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); moveSuggest(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); moveSuggest(-1); }
      else if (e.key === "Escape") { if (!$("web-suggest").hidden) { hideSuggest(); e.stopPropagation(); } else { q.value = ""; syncStar(); } }
    });
    q.addEventListener("blur", function () { setTimeout(hideSuggest, 150); });
    $("web-suggest").addEventListener("mousedown", function (e) {
      var li = e.target.closest(".web-sug"); if (!li) return;
      e.preventDefault();
      var it = sugItems[+li.dataset.i]; hideSuggest(); open({ kind: it.kind, url: it.url, label: it.label }); q.value = ""; syncStar();
    });
    $("web-star").addEventListener("click", function () {
      var r = resolve(q.value);
      if (!r || r.kind !== "site") { toast("Type a web address first, like wikipedia.org"); q.focus(); return; }
      var i = st.bookmarks.findIndex(function (b) { return b.url === r.url; });
      if (i >= 0) { st.bookmarks.splice(i, 1); toast("Removed bookmark"); }
      else { st.bookmarks.unshift({ name: hostOf(r.url), url: r.url, t: Date.now() }); toast("Bookmarked " + hostOf(r.url)); }
      save(); renderBookmarks(); syncStar();
    });
    $("web-newtab").addEventListener("change", function (e) { st.newTab = e.target.checked; save(); });

    // Shortcut tiles, bookmark and history links: record the visit, and honour the new-tab setting.
    document.getElementById("web").addEventListener("click", function (e) {
      var link = e.target.closest(".web-tile-link, .web-row-link");
      if (link && !editing) {
        e.preventDefault();
        var label = link.querySelector("b, .web-tile-name").textContent;
        var isSearch = link.querySelector(".web-ico-search") && /duckduckgo\.com\/\?q=/.test(link.href);
        open({ kind: isSearch ? "search" : "site", url: link.href, label: isSearch ? label.replace(/^“|”$/g, "") : label });
        return;
      }
      if (link && editing) { e.preventDefault(); return; }
      var rm = e.target.closest("[data-remove]");
      if (rm) { st.shortcuts.splice(+rm.dataset.remove, 1); save(); renderShortcuts(); return; }
      var bm = e.target.closest("[data-bm]");
      if (bm) { st.bookmarks.splice(+bm.dataset.bm, 1); save(); renderBookmarks(); syncStar(); return; }
      var hs = e.target.closest("[data-hist]");
      if (hs) { st.history.splice(+hs.dataset.hist, 1); save(); renderHistory(); return; }
      if (e.target.closest("#web-sc-add")) { $("web-sc-form").hidden = false; $("web-sc-url").focus(); }
    });
    $("web-sc-edit").addEventListener("click", function () { editing = !editing; if (!editing) $("web-sc-form").hidden = true; renderShortcuts(); });
    $("web-sc-reset").addEventListener("click", function () { st.shortcuts = DEFAULT_SHORTCUTS.slice(); save(); renderShortcuts(); toast("Shortcuts reset"); });
    $("web-sc-cancel").addEventListener("click", function () { $("web-sc-form").hidden = true; });
    $("web-sc-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var r = resolve($("web-sc-url").value);
      if (!r || r.kind !== "site") { toast("That doesn't look like a web address. Try something like desmos.com"); return; }
      var name = $("web-sc-name").value.trim() || hostOf(r.url);
      st.shortcuts.push({ name: name.slice(0, 40), url: r.url }); save();
      $("web-sc-name").value = ""; $("web-sc-url").value = ""; $("web-sc-form").hidden = true;
      renderShortcuts(); toast("Added " + name);
    });
    $("web-hist-clear").addEventListener("click", function () { st.history = []; save(); renderHistory(); toast("History cleared"); });
    document.addEventListener("keydown", function (e) {
      if ($("web").hidden) return;
      var t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA");
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && (e.key === "l" || e.key === "L"))) { e.preventDefault(); q.focus(); q.select(); }
    });
  }
  function boot() { init(); if (location.hash === "#browse") show(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.FGFAWeb = { show: show, resolve: resolve };
})();
