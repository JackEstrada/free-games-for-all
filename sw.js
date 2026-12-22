/* Offline support.
 * The site shell is network-first so updates show up right away; game files, Flash files and
 * Ruffle are cache-first, so any game you've opened once keeps working offline. Covers show from
 * the cache but refresh in the background, and old ones are cleared whenever VERSION changes.
 * Bump VERSION when you change index.html, assets/ or flash.html, and the matching ?v= numbers in
 * index.html and stats.html. GitHub Pages lets browsers keep files for 10 minutes; "no-cache" and
 * ?v= make sure an update is seen on the first reload instead.
 */
const VERSION = "v27";
const SHELL = "fgfa-shell-" + VERSION;
const GAMES = "fgfa-games";
const SHELL_FILES = [
  "./", "index.html", "flash.html", "manifest.webmanifest", "icon.svg",
  "assets/style.css", "assets/app.js", "assets/saves.js", "assets/web.js", "assets/stats.js", "assets/vault.js", "assets/energy.js", "assets/live.js", "assets/live.css",
  "games/doodle-rumors/index.html", "games/doodle-rumors/style.css", "games/doodle-rumors/game.js", "games/doodle-rumors/peerjs.min.js", "stats.html", "assets/catalog.js", "assets/meta.js", "ruffle/ruffle.js",
];
const CACHE_FIRST = ["games/", "flash/", "ruffle/"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("fgfa-shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => caches.open(GAMES))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => /\/thumbs\/|\/doodle-rumors\//.test(r.url)).map((r) => c.delete(r)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const base = new URL("./", self.registration.scope).pathname;
  if (!url.pathname.startsWith(base)) return;
  const rel = url.pathname.slice(base.length);
  if (rel === "news.json") return; // announcements always come straight from the site

  if (rel.startsWith("thumbs/")) {
    const fresh = fetch(req, { cache: "no-cache" }).then((res) => {
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        return caches.open(GAMES).then((c) => c.put(req, copy)).then(() => res);
      }
      return res;
    });
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fresh));
    return;
  }

  if (CACHE_FIRST.some((p) => rel.startsWith(p)) && rel !== "ruffle/ruffle.js" && !rel.startsWith("games/doodle-rumors/")) { // our own game still gets updates
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(GAMES).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  e.respondWith(
    fetch(req, { cache: "no-cache" }).then((res) => {
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
