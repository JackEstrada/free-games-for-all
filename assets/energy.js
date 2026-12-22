/* The level badge powers up as you climb: a soft pulse, then sparks, then lightning, an overload at 99,
 * and whatever it is that happens at Infinity. Draws on one canvas over the progress panel, only while it's
 * on screen, and not at all for people who ask for reduced motion.
 */
(function () {
  "use strict";
  var badge = document.getElementById("pg-level"), panel = document.querySelector(".side"), chip = document.getElementById("level");
  if (!badge || !panel) return;
  // from: lowest level for the tier. arcs: bolts alive at once. reach: how far they jump, in badge widths.
  var TIERS = [
    { from: 1, arcs: 0, reach: 0, sparks: 0, orbit: 0, hue: [40] },
    { from: 5, arcs: 0, reach: 0, sparks: 0.05, orbit: 0, hue: [40] },
    { from: 10, arcs: 0.35, reach: 0.35, sparks: 0.1, orbit: 0, hue: [48] },
    { from: 20, arcs: 1.2, reach: 0.5, sparks: 0.18, orbit: 0, hue: [195] },
    { from: 35, arcs: 2.2, reach: 0.65, sparks: 0.28, orbit: 1, hue: [195, 215] },
    { from: 50, arcs: 3.2, reach: 0.85, sparks: 0.4, orbit: 2, hue: [265, 200] },
    { from: 75, arcs: 4.5, reach: 1.1, sparks: 0.6, orbit: 3, hue: [320, 265, 195] },
    { from: 99, arcs: 7, reach: 1.7, sparks: 1.3, orbit: 3, hue: [190, 205, 52], jump: 1.4, waves: 150 },
    { from: Infinity, arcs: 11, reach: 2.4, sparks: 2.6, orbit: 6, hue: null, jump: 3, waves: 80, inward: 1.2 }
  ];
  var tier = TIERS[0], index = 0, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), dpr = 1;
  canvas.className = "energy"; canvas.setAttribute("aria-hidden", "true"); panel.appendChild(canvas);
  var bolts = [], sparks = [], waves = [], frame = 0, running = false, seen = true, box = null, edges = [];
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  function rand(a, b) { return a + Math.random() * (b - a); }
  function hue() { return tier.hue ? tier.hue[Math.floor(Math.random() * tier.hue.length)] : (frame * 2 + Math.random() * 140) % 360; }

  function measure() {
    var p = panel.getBoundingClientRect(), b = badge.getBoundingClientRect(), pad = 60; // room to spill past the panel
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = p.width + pad * 2 + "px"; canvas.style.height = p.height + pad * 2 + "px";
    canvas.width = (p.width + pad * 2) * dpr; canvas.height = (p.height + pad * 2) * dpr;
    box = { x: b.left - p.left + badge.offsetWidth / 2 + pad, y: b.top - p.top + badge.offsetHeight / 2 + pad, r: badge.offsetWidth / 2, w: p.width + pad * 2, h: p.height + pad * 2 };
    // places the big bolts leap to: corners of the cards in the panel
    edges = [];
    panel.querySelectorAll(".counts div, .xp-bar, .pg-next, #pg-badges, .vault").forEach(function (n) {
      var r = n.getBoundingClientRect(), l = r.left - p.left + pad, t = r.top - p.top + pad;
      edges.push([l, t], [l + r.width, t], [l + r.width, t + r.height], [l, t + r.height]);
    });
  }

  // A jagged path between two points, by midpoint displacement.
  function jag(x1, y1, x2, y2, rough) {
    var pts = [[x1, y1], [x2, y2]];
    for (var d = Math.hypot(x2 - x1, y2 - y1) * rough; d > 2.2; d /= 2) {
      var next = [pts[0]];
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = rand(-d, d);
        next.push([(a[0] + b[0]) / 2 - (b[1] - a[1]) / len * o, (a[1] + b[1]) / 2 + (b[0] - a[0]) / len * o], b);
      }
      pts = next; if (pts.length > 60) break;
    }
    return pts;
  }
  function addBolt(leap) {
    var a = rand(0, 6.283), to = null, r = box.r;
    if (leap && edges.length) { to = edges[Math.floor(Math.random() * edges.length)]; a = Math.atan2(to[1] - box.y, to[0] - box.x) + rand(-0.4, 0.4); }
    else { var far = r + r * 2 * tier.reach * rand(0.45, 1), b = a + rand(-0.6, 0.6); to = [box.x + Math.cos(b) * far, box.y + Math.sin(b) * far]; }
    var bolt = { a: a, to: to, life: leap ? 13 : Math.round(rand(5, 11)), hue: hue(), w: leap ? 2 : rand(0.9, 1.6), leap: leap }; bolt.max = bolt.life; bolts.push(bolt);
    if (leap) for (var i = 0; i < 5; i++) spark(to[0], to[1], bolt.hue);
  }
  function spark(x, y, h) { var a = rand(0, 6.283), v = rand(0.5, 2.4); sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(14, 34), hue: h }); }
  function trace(pts, h, w, alpha) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = "hsla(" + h + ",100%,60%," + alpha * 0.22 + ")"; ctx.lineWidth = w * 6; ctx.stroke();
    ctx.strokeStyle = "hsla(" + h + ",100%,68%," + alpha * 0.75 + ")"; ctx.lineWidth = w * 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255," + alpha + ")"; ctx.lineWidth = w * 0.8; ctx.stroke();
  }

  function draw() {
    if (frame % 90 === 0) measure();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, box.w, box.h); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = ctx.lineJoin = "round";
    var x = box.x, y = box.y, r = box.r, i;
    if (index) { // breathing halo
      var size = r * (1.35 + index * 0.16 + Math.sin(frame / 26) * 0.1), hh = tier.hue ? tier.hue[0] : (frame * 2) % 360, g = ctx.createRadialGradient(x, y, r * 0.8, x, y, size);
      g.addColorStop(0, "hsla(" + hh + ",100%,60%," + (0.16 + index * 0.05) + ")"); g.addColorStop(1, "hsla(" + hh + ",100%,60%,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, size, 0, 6.2832); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); ctx.fill("evenodd"); // a ring, so the number stays readable
    }
    for (i = 0; i < tier.orbit; i++) { // comets on tilted rings
      var tilt = i * 1.05 + frame / 400, R = r * (1.3 + (i % 3) * 0.17), sp = frame / (24 + i * 5) * (i % 2 ? -1 : 1), h2 = tier.hue ? tier.hue[i % tier.hue.length] : (frame * 2 + i * 60) % 360;
      for (var k = 0; k < 16; k++) {
        var t = sp - k * 0.075 * (i % 2 ? -1 : 1), ex = Math.cos(t) * R, ey = Math.sin(t) * R * 0.42; ctx.fillStyle = "hsla(" + h2 + ",100%,75%," + (1 - k / 16) * 0.85 + ")";
        ctx.beginPath(); ctx.arc(x + ex * Math.cos(tilt) - ey * Math.sin(tilt), y + ex * Math.sin(tilt) + ey * Math.cos(tilt), 2.3 * (1 - k / 18), 0, 7); ctx.fill();
      }
    }
    if (tier.waves && frame % tier.waves === 0) waves.push({ r: r, hue: hue() });
    waves = waves.filter(function (w) {
      w.r += 2.1; var al = 1 - (w.r - r) / (r * 3); if (al <= 0) return false;
      var ring = [], n = 44; for (var q = 0; q <= n; q++) { var an = q % n / n * 6.283, rr = w.r + Math.sin(an * 9 + w.r) * 1.6; ring.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr]); }
      trace(ring, w.hue, 0.8, al * 0.55); return true;
    });
    if (tier.inward && Math.random() < tier.inward) { var ia = rand(0, 6.283), id = r * rand(2.4, 3.6); sparks.push({ x: x + Math.cos(ia) * id, y: y + Math.sin(ia) * id, pull: true, vx: 0, vy: 0, life: 70, hue: hue() }); }
    if (Math.random() < tier.arcs / 8) addBolt(false);
    if (tier.jump && Math.random() < tier.jump / 40) addBolt(true);
    for (var s = tier.sparks; s > 0; s--) if (Math.random() < s) { var sa = rand(0, 6.283); spark(x + Math.cos(sa) * r, y + Math.sin(sa) * r, hue()); }
    bolts = bolts.filter(function (b) {
      if (!b.path || b.life % 3 === 0) b.path = jag(x + Math.cos(b.a) * r * 0.96, y + Math.sin(b.a) * r * 0.96, b.to[0], b.to[1], b.leap ? 0.16 : 0.26);
      var al = Math.min(1, b.life / b.max * 1.5); trace(b.path, b.hue, b.w, al);
      if (b.path.length > 12 && b.w > 1.1) { var m = b.path[Math.floor(b.path.length * 0.55)], f = b.path[b.path.length - 1]; if (b.life % 3 === 0 || !b.fork) b.fork = jag(m[0], m[1], m[0] + (f[0] - m[0]) * 0.7 + rand(-14, 14), m[1] + (f[1] - m[1]) * 0.7 + rand(-14, 14), 0.3); trace(b.fork, b.hue, b.w * 0.6, al * 0.7); }
      return --b.life > 0;
    });
    sparks = sparks.filter(function (p) {
      if (p.pull) { var dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < r * 1.08) return false; p.vx = dx / d * 2.6 - dy / d * 1.7; p.vy = dy / d * 2.6 + dx / d * 1.7; } else p.vy += 0.045;
      ctx.strokeStyle = "hsla(" + p.hue + ",100%,76%," + Math.min(1, p.life / 16) + ")"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); p.x += p.vx; p.y += p.vy; ctx.lineTo(p.x + p.vx * 1.5, p.y + p.vy * 1.5); ctx.stroke(); return --p.life > 0;
    });
    if (sparks.length > 160) sparks.splice(0, sparks.length - 160);
  }

  var last = 0;
  function loop(now) {
    if (!index || !seen || document.hidden || still.matches || document.getElementById("lobby").hidden) { running = false; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    requestAnimationFrame(loop);
    if (now - last < 21) return; last = now; // about 45 frames a second is plenty
    draw(); frame++;
  }
  function wake() { if (!running && index && seen && !document.hidden && !still.matches) { running = true; measure(); requestAnimationFrame(loop); } }
  function update() {
    var text = badge.textContent, lvl = text === "∞" ? Infinity : +text || 1, i = 0;
    TIERS.forEach(function (t, k) { if (lvl >= t.from) i = k; });
    index = i; tier = TIERS[i]; badge.dataset.tier = chip.dataset.tier = i; wake();
  }
  new MutationObserver(update).observe(badge, { childList: true, characterData: true, subtree: true });
  new MutationObserver(wake).observe(document.getElementById("lobby"), { attributes: true, attributeFilter: ["hidden"] });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }).observe(panel);
  window.addEventListener("resize", function () { if (running) measure(); });
  document.addEventListener("visibilitychange", wake);
  update();
})();
