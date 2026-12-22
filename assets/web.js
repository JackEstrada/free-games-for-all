/* Web: a small browser inside the arcade. One bar takes a web address or a search. Sites load in
 * tabs inside the page (each one an iframe pointed straight at the site, so the browser and any network
 * rules treat it exactly like visiting it). Sites known to refuse framing get a card with a button to
 * open them in a real tab; video and doc links are switched to their embeddable forms. Searches show
 * DuckDuckGo instant answers and Wikipedia results in the page, with a link to DuckDuckGo's full results.
 * Shortcuts, bookmarks and history live under one localStorage key, so save files include them.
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
      outside: d.outside === true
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
    if (target.kind === "site" && window.FGFAVault && window.FGFAVault.address(target.url)) return;
    st.history.unshift({ kind: target.kind, url: target.url, label: target.label, t: Date.now() });
    if (st.history.length > HISTORY_MAX) st.history.length = HISTORY_MAX;
    save();
    renderHistory();
    if (st.outside) { openOutside(target.url); return; }
    navigate(target, !!(opts && opts.newViewTab));
  }
  function openOutside(url) {
    var a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function go(raw) { var r = resolve(raw); if (r) { hideSuggest(); open(r, { newViewTab: true }); $("web-q").value = ""; } }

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

  // ---------- In-page browser ----------
  // Sites that send headers forbidding other pages from showing them. Framing them only shows an error,
  // so they get a card with a button that opens them in a real tab.
  var NO_FRAME = /(^|\.)(duckduckgo\.com|google\.[a-z.]+|youtube\.com|github\.com|reddit\.com|x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|discord\.com|amazon\.[a-z.]+|netflix\.com|linkedin\.com|bing\.com|chatgpt\.com|openai\.com|twitch\.tv|spotify\.com|roblox\.com|microsoft\.com|office\.com|live\.com|apple\.com|yahoo\.com|pinterest\.com|quizlet\.com|stackoverflow\.com|chess\.com)$/i;
  // Sites known to work inside a frame: no "blank page?" note for these.
  var FRAME_OK = /(^|\.)(wikipedia\.org|wiktionary\.org|wikibooks\.org|wikimedia\.org|youtube-nocookie\.com|desmos\.com)$/i;
  var TAB_MAX = 8;

  function planFor(url) {
    var u; try { u = new URL(url); } catch (e) { return { blocked: true, src: url }; }
    var host = u.hostname.toLowerCase(), m;
    // Video and document links have embeddable forms that are allowed in frames.
    if (/(^|\.)youtube\.com$/.test(host) && ((m = u.searchParams.get("v")) || (m = (u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{6,})/) || [])[1]))) {
      return { src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(m), ok: true };
    }
    if (host === "youtu.be" && (m = u.pathname.slice(1).split("/")[0])) return { src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(m), ok: true };
    if (host === "scratch.mit.edu" && (m = u.pathname.match(/^\/projects\/(\d+)/))) return { src: "https://scratch.mit.edu/projects/" + m[1] + "/embed", ok: true };
    if (host === "docs.google.com" && (m = u.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/))) {
      return { src: "https://docs.google.com/" + m[1] + "/d/" + m[2] + "/preview", ok: true, tip: "Shown read-only here. Open it in a new tab to edit." };
    }
    if (host === "docs.google.com" && /^\/forms\/.*\/viewform/.test(u.pathname)) { u.searchParams.set("embedded", "true"); return { src: u.href, ok: true }; }
    if (host === "drive.google.com" && (m = u.pathname.match(/^\/file\/d\/([\w-]+)/))) return { src: "https://drive.google.com/file/d/" + m[1] + "/preview", ok: true };
    if (NO_FRAME.test(host)) {
      var tip = /youtube\.com$/.test(host) ? "Tip: paste a link to a YouTube video and it plays right here."
        : /duckduckgo|google|bing|yahoo/.test(host) ? "Tip: type your search in the bar above and the results show here."
        : /docs\.google|drive\.google/.test(host) ? "Tip: paste a link to a specific doc, sheet or slide deck to view it here." : "";
      return { blocked: true, src: url, tip: tip };
    }
    return { src: u.href, ok: FRAME_OK.test(host) };
  }

  var tabs = [], active = null, tabSeq = 0, viewing = false, noteHidden = {};

  function showHome() {
    viewing = false;
    $("web-view").hidden = true; document.querySelector("#web .web-inner").hidden = false;
    $("web").classList.remove("viewing");
    var r = $("web-resume");
    r.hidden = !tabs.length;
    r.textContent = tabs.length === 1 ? "Back to your open page" : "Back to your " + tabs.length + " open pages";
  }
  function showView() {
    viewing = true;
    document.querySelector("#web .web-inner").hidden = true; $("web-view").hidden = false;
    $("web").classList.add("viewing");
    window.scrollTo(0, 0); fitView();
  }
  function fitView() {
    if (!viewing || document.fullscreenElement) return;
    var top = $("web-view").getBoundingClientRect().top + window.scrollY;
    $("web-view").style.height = Math.max(360, window.innerHeight - top) + "px";
  }
  window.addEventListener("resize", fitView);
  function current() { return active && active.stack[active.pos]; }

  function newTab() {
    if (tabs.length >= TAB_MAX) closeTab(tabs[0], true);
    var t = { id: ++tabSeq, stack: [], pos: -1, panel: h("div", "wv-panel") };
    t.panel.hidden = true; t.panel.setAttribute("role", "tabpanel");
    $("wv-body").appendChild(t.panel);
    tabs.push(t);
    return t;
  }
  function navigate(target, inNewTab) {
    target = { kind: target.kind, url: target.url, label: target.label };
    // A DuckDuckGo results address (from history or a bookmark) becomes an in-page search.
    try { var du = new URL(target.url); if (/(^|\.)duckduckgo\.com$/.test(du.hostname) && du.searchParams.get("q")) target = { kind: "search", url: searchUrl(du.searchParams.get("q")), label: du.searchParams.get("q") }; } catch (e) {}
    var t = inNewTab || !active ? newTab() : active;
    t.stack = t.stack.slice(0, t.pos + 1); t.stack.push(target); t.pos = t.stack.length - 1;
    activate(t); renderTab(t); showView();
  }
  function activate(t) {
    active = t;
    tabs.forEach(function (x) { x.panel.hidden = x !== t; });
    renderTabs(); syncBar();
  }
  function closeTab(t, quiet) {
    var i = tabs.indexOf(t); if (i < 0) return;
    t.panel.remove(); tabs.splice(i, 1);
    if (quiet) return;
    if (active === t) { active = tabs[i] || tabs[i - 1] || null; }
    if (active) activate(active); else { renderTabs(); showHome(); $("web-q").focus(); }
  }
  function tabTitle(e) { return e.kind === "search" ? e.label : (e.label && e.label !== e.url ? e.label : hostOf(e.url)); }

  function renderTabs() {
    var wrap = $("wv-tabs"), frag = document.createDocumentFragment();
    tabs.forEach(function (t) {
      var e = t.stack[t.pos]; if (!e) return;
      var b = h("div", "wv-tab"); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(t === active)); b.dataset.tab = t.id; b.tabIndex = 0;
      b.title = e.kind === "search" ? "Search: " + e.label : e.url;
      b.appendChild(iconFor(e.kind === "search" ? null : e.url, e.kind === "search"));
      b.appendChild(h("span", "wv-tab-name", tabTitle(e)));
      var x = h("button", "wv-tab-x"); x.type = "button"; x.dataset.close = t.id; x.setAttribute("aria-label", "Close " + tabTitle(e));
      x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      b.appendChild(x); frag.appendChild(b);
    });
    var plus = h("button", "wv-tab-new"); plus.type = "button"; plus.id = "wv-new"; plus.setAttribute("aria-label", "New tab"); plus.title = "New tab";
    plus.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
    frag.appendChild(plus);
    wrap.replaceChildren(frag);
  }
  function syncBar() {
    var e = current();
    $("wv-q").value = e ? (e.kind === "search" ? e.label : e.url) : "";
    $("wv-back").disabled = !active || active.pos <= 0;
    $("wv-fwd").disabled = !active || active.pos >= active.stack.length - 1;
    $("wv-out").href = e ? e.url : "#";
    var on = !!(e && e.kind === "site" && isBookmarked(e.url));
    $("wv-star").setAttribute("aria-pressed", String(on));
    $("wv-star").setAttribute("aria-label", on ? "Remove bookmark" : "Bookmark this page");
    var plan = e && e.kind === "site" ? planFor(e.url) : null;
    var note = plan && !plan.blocked && (!plan.ok || plan.tip) && !noteHidden[active.id + ":" + active.pos];
    $("wv-note").hidden = !note;
    if (note) {
      $("wv-note-text").textContent = plan.tip || "Blank, or says it refused to connect? That site doesn't allow other pages to show it.";
      $("wv-note-out").href = e.url;
    }
    document.title = (e ? tabTitle(e) + " · " : "") + "Web · Free Games For All";
  }

  function renderTab(t) {
    var e = t.stack[t.pos], panel = t.panel;
    panel.replaceChildren();
    if (e.kind === "search") { renderResults(panel, e.label); }
    else {
      var plan = planFor(e.url);
      if (plan.blocked) panel.appendChild(blockedCard(e.url, plan.tip));
      else {
        var f = document.createElement("iframe");
        f.className = "wv-frame"; f.title = tabTitle(e);
        f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-presentation");
        f.setAttribute("allow", "fullscreen; autoplay; clipboard-write; encrypted-media; picture-in-picture");
        f.referrerPolicy = "strict-origin-when-cross-origin";
        f.src = plan.src;
        panel.appendChild(f);
      }
    }
    renderTabs(); if (t === active) syncBar();
  }

  function blockedCard(url, tip) {
    var c = h("div", "wv-card");
    c.appendChild(iconFor(url));
    c.appendChild(h("h2", null, hostOf(url) + " can't open inside another page"));
    c.appendChild(h("p", null, "This site tells browsers not to show it inside other sites, so it has to open in its own tab."));
    var a = h("a", "btn btn-primary", "Open " + hostOf(url) + " in a new tab"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    c.appendChild(a);
    if (tip) c.appendChild(h("p", "wv-tip", tip));
    return c;
  }

  // ---------- In-page search results ----------
  var jsonpSeq = 0;
  function ddgAnswer(q) {
    return new Promise(function (resolveP) {
      var cb = "__fgfaDdg" + (++jsonpSeq), s = document.createElement("script"), done = false;
      function finish(d) { if (done) return; done = true; window[cb] = function () {}; s.remove(); resolveP(d || null); }
      window[cb] = finish;
      s.onerror = function () { finish(null); };
      setTimeout(function () { finish(null); }, 6000);
      s.src = "https://api.duckduckgo.com/?q=" + encodeURIComponent(q) + "&format=json&no_html=1&skip_disambig=1&no_redirect=1&t=freegamesforall&callback=" + cb;
      document.head.appendChild(s);
    });
  }
  function wikiSearch(q) {
    var url = "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=8&srprop=snippet&srsearch=" + encodeURIComponent(q);
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function plain(html) { var d = new DOMParser().parseFromString("<body>" + (html || ""), "text/html"); return d.body.textContent || ""; }
  function resultRow(title, url, text, kind) {
    var li = h("li", "wv-result");
    var a = h("a", null); a.href = url; a.dataset.kind = kind || "site"; a.dataset.label = title;
    a.appendChild(h("small", null, kind === "search" ? "Search" : hostOf(url)));
    a.appendChild(h("b", null, title));
    if (text) a.appendChild(h("span", null, text));
    li.appendChild(a);
    return li;
  }
  function renderResults(panel, q) {
    var page = h("div", "wv-results");
    var head = h("div", "wv-res-head");
    head.appendChild(h("h2", null, "Results for “" + q + "”"));
    var all = h("a", "btn", "All web results on DuckDuckGo"); all.href = searchUrl(q); all.target = "_blank"; all.rel = "noopener noreferrer";
    all.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>');
    head.appendChild(all);
    page.appendChild(head);
    var answer = h("div", "wv-answer"); answer.hidden = true; page.appendChild(answer);
    var list = h("ol", "wv-result-list"); page.appendChild(list);
    var status = h("p", "wv-status", "Searching…"); page.appendChild(status);
    panel.appendChild(page);

    var pending = 2, found = 0;
    function settle() { if (--pending === 0) status.textContent = found ? "Want more? DuckDuckGo's full results open in a new tab with the button above." : "Nothing came up here. Try other words, or see all web results on DuckDuckGo."; }

    ddgAnswer(q).then(function (d) {
      if (d) {
        var text = d.Answer || d.AbstractText || d.Definition;
        if (text && typeof text === "string") {
          found++;
          answer.hidden = false;
          if (d.Heading) answer.appendChild(h("h3", null, d.Heading));
          answer.appendChild(h("p", null, text));
          var src = d.AbstractURL || d.DefinitionURL;
          if (src) { var a = h("a", null, (d.AbstractSource || d.DefinitionSource || hostOf(src)) + " →"); a.href = src; a.dataset.kind = "site"; a.dataset.label = d.Heading || hostOf(src); answer.appendChild(a); }
          answer.appendChild(h("small", null, "Instant answer from DuckDuckGo"));
        }
        var topics = [];
        (d.Results || []).concat(d.RelatedTopics || []).forEach(function (r) { if (r && r.FirstURL) topics.push(r); else if (r && r.Topics) topics = topics.concat(r.Topics); });
        topics.slice(0, 5).forEach(function (r) {
          var u; try { u = new URL(r.FirstURL); } catch (e) { return; }
          if (/duckduckgo\.com$/.test(u.hostname)) {
            var name = decodeURIComponent(u.pathname.slice(1)).replace(/_/g, " ").replace(/^c\//, "");
            if (name) { found++; list.appendChild(resultRow(name, searchUrl(name), r.Text, "search")); }
          } else { found++; list.appendChild(resultRow(r.Text || hostOf(u.href), u.href, "", "site")); }
        });
      }
      settle();
    });
    wikiSearch(q).then(function (d) {
      var hits = d && d.query && d.query.search || [];
      hits.forEach(function (x) {
        found++;
        list.appendChild(resultRow(x.title, "https://en.wikipedia.org/wiki/" + encodeURIComponent(x.title.replace(/ /g, "_")), plain(x.snippet) + "…", "site"));
      });
      settle();
    });
  }

  function initView() {
    $("wv-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var r = resolve($("wv-q").value); if (!r) return;
      open(r); $("wv-q").blur();
    });
    $("wv-q").addEventListener("focus", function () { this.select(); });
    $("wv-q").addEventListener("keydown", function (e) { if (e.key === "Escape") { syncBar(); this.blur(); e.stopPropagation(); } });
    $("wv-back").addEventListener("click", function () { if (active && active.pos > 0) { active.pos--; renderTab(active); } });
    $("wv-fwd").addEventListener("click", function () { if (active && active.pos < active.stack.length - 1) { active.pos++; renderTab(active); } });
    $("wv-reload").addEventListener("click", function () { if (active) renderTab(active); });
    $("wv-home").addEventListener("click", function () { showHome(); show(); });
    $("wv-full").addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if ($("web-view").requestFullscreen) $("web-view").requestFullscreen().catch(function () {});
    });
    $("wv-star").addEventListener("click", function () {
      var e = current();
      if (!e || e.kind !== "site") { toast("Searches can't be bookmarked. Open a site first."); return; }
      var i = st.bookmarks.findIndex(function (b) { return b.url === e.url; });
      if (i >= 0) { st.bookmarks.splice(i, 1); toast("Removed bookmark"); }
      else { st.bookmarks.unshift({ name: tabTitle(e), url: e.url, t: Date.now() }); toast("Bookmarked " + hostOf(e.url)); }
      save(); renderBookmarks(); syncBar();
    });
    $("wv-note-x").addEventListener("click", function () { if (active) noteHidden[active.id + ":" + active.pos] = 1; $("wv-note").hidden = true; });
    $("web-resume").addEventListener("click", function () { if (active) { showView(); syncBar(); } });
    $("wv-tabs").addEventListener("click", function (e) {
      var x = e.target.closest("[data-close]");
      if (x) { closeTab(tabs.find(function (t) { return t.id === +x.dataset.close; })); return; }
      if (e.target.closest("#wv-new")) { showHome(); show(); return; }
      var tb = e.target.closest("[data-tab]");
      if (tb) activate(tabs.find(function (t) { return t.id === +tb.dataset.tab; }));
    });
    $("wv-tabs").addEventListener("keydown", function (e) {
      var tb = e.target.closest("[data-tab]");
      if (tb && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); activate(tabs.find(function (t) { return t.id === +tb.dataset.tab; })); }
    });
    // Result links open in the same in-page tab (ctrl/shift-click still opens a real browser tab).
    $("wv-body").addEventListener("click", function (e) {
      var a = e.target.closest(".wv-results a[data-kind]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      var kind = a.dataset.kind;
      open({ kind: kind, url: a.href, label: kind === "search" ? a.dataset.label : a.dataset.label });
    });
  }

  // ---------- Page wiring ----------
  function show() {
    renderShortcuts(); renderBookmarks(); renderHistory(); syncStar();
    $("web-newtab").checked = st.outside;
    if (viewing && tabs.length) showView(); else showHome();
    setTimeout(function () { $("web-q").focus(); }, 50);
  }

  function init() {
    if (!$("web") || init.done) return; init.done = true;
    var q = $("web-q");
    $("web-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (sugActive >= 0 && sugItems[sugActive]) { var it = sugItems[sugActive]; hideSuggest(); open({ kind: it.kind, url: it.url, label: it.label }, { newViewTab: true }); q.value = ""; syncStar(); return; }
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
      var it = sugItems[+li.dataset.i]; hideSuggest(); open({ kind: it.kind, url: it.url, label: it.label }, { newViewTab: true }); q.value = ""; syncStar();
    });
    $("web-star").addEventListener("click", function () {
      var r = resolve(q.value);
      if (!r || r.kind !== "site") { toast("Type a web address first, like wikipedia.org"); q.focus(); return; }
      var i = st.bookmarks.findIndex(function (b) { return b.url === r.url; });
      if (i >= 0) { st.bookmarks.splice(i, 1); toast("Removed bookmark"); }
      else { st.bookmarks.unshift({ name: hostOf(r.url), url: r.url, t: Date.now() }); toast("Bookmarked " + hostOf(r.url)); }
      save(); renderBookmarks(); syncStar();
    });
    $("web-newtab").addEventListener("change", function (e) { st.outside = e.target.checked; save(); });
    initView();

    // Shortcut tiles, bookmark and history links: record the visit, and honour the new-tab setting.
    document.getElementById("web").addEventListener("click", function (e) {
      var link = e.target.closest(".web-tile-link, .web-row-link");
      if (link && !editing) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        var label = link.querySelector("b, .web-tile-name").textContent;
        var isSearch = link.querySelector(".web-ico-search") && /duckduckgo\.com\/\?q=/.test(link.href);
        open({ kind: isSearch ? "search" : "site", url: link.href, label: isSearch ? label.replace(/^“|”$/g, "") : label }, { newViewTab: true });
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
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && (e.key === "l" || e.key === "L"))) {
        e.preventDefault(); var bar = viewing ? $("wv-q") : q; bar.focus(); bar.select();
      }
    });
  }
  function boot() { init(); if (location.hash === "#browse") show(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.FGFAWeb = { show: show, resolve: resolve, plan: planFor };
})();
