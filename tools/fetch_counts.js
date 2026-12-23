// Reads every counter from Abacus and writes counts.json: { updated, visitors, players: { <game id>: n }, hot: { <game id>: new players lately }, days }.
// "days" is one copy of the totals per day for the last few days, carried over from the file it replaces, so "hot" can be worked out.
// Run by .github/workflows/counts.yml once an hour; stays under Abacus's limit of 30 lookups per 10 seconds.
const fs = require("fs"), vm = require("vm");
const API = "https://abacus.jasoncameron.dev/get/fgfa-q7m2xk/";
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync("assets/catalog.js", "utf8"), ctx);
const ids = ctx.window.CATALOG.map((g) => g.id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(key) {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(API + key);
    if (r.status === 404) return 0;
    if (r.status === 429) { await wait(11000); continue; }
    if (!r.ok) throw new Error(key + " " + r.status);
    return (await r.json()).value;
  }
  throw new Error(key + " rate limited");
}
(async () => {
  const out = { updated: new Date().toISOString(), visitors: await get("visitors"), players: {} };
  for (const id of ids) { await wait(400); out.players[id] = await get("p-" + id); }
  let old = [];
  try { const r = await fetch("https://raw.githubusercontent.com/JackEstrada/free-games-for-all/stats/counts.json", { cache: "no-store" }); if (r.ok) { const d = await r.json(); old = d.days || [{ day: d.updated.slice(0, 10), players: d.players }]; } } catch (e) { console.log("no earlier counts:", e.message); }
  const today = out.updated.slice(0, 10);
  // The first copy of each day is kept; "hot" compares now with the oldest one, up to three days back.
  out.days = old.filter((d) => d.day < today && Date.parse(today) - Date.parse(d.day) <= 3 * 864e5).concat(old.find((d) => d.day === today) || { day: today, players: out.players });
  out.hot = {};
  for (const id of ids) { const was = out.days[0].players[id], n = was === undefined ? 0 : out.players[id] - was; if (n > 0) out.hot[id] = n; }
  fs.writeFileSync(process.argv[2] || "counts.json", JSON.stringify(out));
  console.log("visitors", out.visitors, "games", ids.length);
})().catch((e) => { console.error(e); process.exit(1); });
