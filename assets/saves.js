/* Save files: back up every game's progress to one file and restore it on any computer.
 * Games keep their saves in this site's browser storage: localStorage (Flash games via Ruffle, many HTML5
 * games, the arcade's own profile) and IndexedDB (Unity, Construct and others, often as binary data).
 * The save file is JSON with a small tagging scheme so binary values, dates and blobs survive the trip.
 */
(function () {
  "use strict";
  var FORMAT = "free-games-for-all-save";
  var LAST_KEY = "fgfa:lastBackup";

  function $(id) { return document.getElementById(id); }

  // ---------- Encoding values that JSON can't hold ----------
  function toB64(bytes) {
    var s = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }
  function fromB64(b64) {
    var s = atob(b64), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  var TYPED = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array"];
  // Returns a promise because Blobs have to be read asynchronously.
  function encode(v) {
    if (v === null || typeof v !== "object") return Promise.resolve(v);
    if (v instanceof Date) return Promise.resolve({ $t: "Date", v: v.toISOString() });
    if (v instanceof ArrayBuffer) return Promise.resolve({ $t: "ArrayBuffer", v: toB64(new Uint8Array(v)) });
    if (ArrayBuffer.isView(v)) {
      var name = v.constructor && v.constructor.name;
      return Promise.resolve({ $t: TYPED.indexOf(name) !== -1 ? name : "Uint8Array", v: toB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) });
    }
    if (typeof Blob !== "undefined" && v instanceof Blob) {
      return v.arrayBuffer().then(function (buf) { return { $t: "Blob", type: v.type, v: toB64(new Uint8Array(buf)) }; });
    }
    if (Array.isArray(v)) return Promise.all(v.map(encode));
    var keys = Object.keys(v);
    return Promise.all(keys.map(function (k) { return encode(v[k]); })).then(function (vals) {
      var o = {};
      keys.forEach(function (k, i) { o[k] = vals[i]; });
      if (o.$t !== undefined) return { $t: "Obj", v: o }; // an object that happens to use our tag name
      return o;
    });
  }
  function decode(v) {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(decode);
    if (typeof v.$t === "string") {
      if (v.$t === "Date") return new Date(v.v);
      if (v.$t === "ArrayBuffer") return fromB64(v.v).buffer;
      if (v.$t === "Blob") return new Blob([fromB64(v.v)], { type: v.type || "" });
      if (v.$t === "Obj") { var raw = {}; Object.keys(v.v).forEach(function (k) { raw[k] = decode(v.v[k]); }); return raw; }
      if (TYPED.indexOf(v.$t) !== -1) { var bytes = fromB64(v.v); return new window[v.$t](bytes.buffer); }
    }
    var o = {};
    Object.keys(v).forEach(function (k) { o[k] = decode(v[k]); });
    return o;
  }

  // ---------- IndexedDB helpers ----------
  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function listDatabases() {
    if (!window.indexedDB) return Promise.resolve([]);
    if (indexedDB.databases) return indexedDB.databases().catch(function () { return []; });
    return Promise.resolve([]); // very old browsers can't list databases; localStorage still gets backed up
  }
  function openDb(name, version) {
    return new Promise(function (res, rej) {
      var r = version ? indexedDB.open(name, version) : indexedDB.open(name);
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
      r.onblocked = function () { rej(new Error("A game is still using its save data. Close other tabs of this site and try again.")); };
    });
  }
  function dumpDb(info) {
    return openDb(info.name).then(function (db) {
      var names = Array.prototype.slice.call(db.objectStoreNames);
      var out = { name: db.name, version: db.version, stores: [] };
      if (!names.length) { db.close(); return out; }
      var tx = db.transaction(names, "readonly");
      return Promise.all(names.map(function (sn) {
        var st = tx.objectStore(sn);
        var meta = { name: sn, keyPath: st.keyPath, autoIncrement: st.autoIncrement,
          indexes: Array.prototype.map.call(st.indexNames, function (n) { var ix = st.index(n); return { name: n, keyPath: ix.keyPath, unique: ix.unique, multiEntry: ix.multiEntry }; }) };
        return Promise.all([req(st.getAllKeys()), req(st.getAll())]).then(function (r) {
          meta.keys = r[0]; meta.values = r[1]; return meta;
        });
      })).then(function (stores) {
        db.close();
        return Promise.all(stores.map(function (s) {
          return Promise.all([encode(s.keys), encode(s.values)]).then(function (enc) {
            out.stores.push({ name: s.name, keyPath: s.keyPath, autoIncrement: s.autoIncrement, indexes: s.indexes,
                              inline: s.keyPath !== null, keys: enc[0], values: enc[1] });
          });
        }));
      }).then(function () { return out; });
    });
  }
  function restoreDb(d) {
    return listDatabases().then(function (have) {
      var existing = have.filter(function (x) { return x.name === d.name; })[0];
      var version = Math.max(d.version || 1, existing && existing.version ? existing.version : 1);
      return new Promise(function (res, rej) {
        var r = indexedDB.open(d.name, version);
        r.onupgradeneeded = function () {
          var db = r.result;
          d.stores.forEach(function (s) {
            if (db.objectStoreNames.contains(s.name)) return;
            var opts = {};
            if (s.keyPath !== null && s.keyPath !== undefined) opts.keyPath = s.keyPath;
            if (s.autoIncrement) opts.autoIncrement = true;
            var st = db.createObjectStore(s.name, opts);
            (s.indexes || []).forEach(function (ix) { st.createIndex(ix.name, ix.keyPath, { unique: ix.unique, multiEntry: ix.multiEntry }); });
          });
        };
        r.onblocked = function () { rej(new Error("A game is still using its save data. Close other tabs of this site and try again.")); };
        r.onerror = function () { rej(r.error); };
        r.onsuccess = function () {
          var db = r.result;
          var names = d.stores.map(function (s) { return s.name; }).filter(function (n) { return db.objectStoreNames.contains(n); });
          if (!names.length) { db.close(); res(); return; }
          var tx = db.transaction(names, "readwrite");
          d.stores.forEach(function (s) {
            if (names.indexOf(s.name) === -1) return;
            var st = tx.objectStore(s.name);
            st.clear();
            var keys = decode(s.keys), values = decode(s.values);
            values.forEach(function (v, i) { if (s.inline) st.put(v); else st.put(v, keys[i]); });
          });
          tx.oncomplete = function () { db.close(); res(); };
          tx.onerror = function () { db.close(); rej(tx.error); };
        };
      });
    });
  }

  // ---------- Building and applying a save file ----------
  function buildSave() {
    var ls = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k !== LAST_KEY && k !== "fgfa:broadcast" && k !== "fgfa:newsToken") ls[k] = localStorage.getItem(k);
    }
    return listDatabases().then(function (dbs) {
      return Promise.all(dbs.filter(function (d) { return d.name; }).map(function (d) {
        return dumpDb(d).catch(function () { return null; }); // skip a database we can't read rather than fail the whole save
      }));
    }).then(function (dbs) {
      return { format: FORMAT, version: 1, savedAt: new Date().toISOString(), site: location.host,
               localStorage: ls, indexedDB: dbs.filter(Boolean) };
    });
  }
  function applySave(data) {
    if (!data || data.format !== FORMAT) throw new Error("That file isn't a Free Games For All save file.");
    window.__fgfaRestoring = true;
    Object.keys(data.localStorage || {}).forEach(function (k) {
      try { localStorage.setItem(k, data.localStorage[k]); } catch (e) { /* storage full; keep going */ }
    });
    return (data.indexedDB || []).reduce(function (p, d) { return p.then(function () { return restoreDb(d); }); }, Promise.resolve());
  }

  function fmtBytes(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB"; }
  function lastBackupText() {
    var t = 0; try { t = +localStorage.getItem(LAST_KEY) || 0; } catch (e) {}
    if (!t) return "You haven't made a save file yet.";
    var days = Math.floor((Date.now() - t) / 86400000);
    return "Last save file: " + (days < 1 ? "today" : days === 1 ? "yesterday" : days + " days ago") + ".";
  }
  function setStatus(msg, kind) {
    var s = $("saves-status");
    s.textContent = msg; s.className = "saves-status" + (kind ? " " + kind : ""); s.hidden = !msg;
  }
  function busy(on) { ["saves-download", "saves-load"].forEach(function (id) { $(id).disabled = on; }); }

  function download() {
    busy(true); setStatus("Packing up your saves…");
    buildSave().then(function (data) {
      var json = JSON.stringify(data);
      var blob = new Blob([json], { type: "application/json" });
      var a = document.createElement("a");
      var d = new Date(), stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      a.href = URL.createObjectURL(blob);
      a.download = "free-games-save-" + stamp + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
      $("saves-last").textContent = lastBackupText();
      var games = (data.indexedDB || []).length + Object.keys(data.localStorage).length;
      setStatus("Downloaded your save file (" + fmtBytes(blob.size) + ", " + games + " saved items). Keep it somewhere safe, like Google Drive or a USB stick.", "ok");
    }).catch(function (e) {
      setStatus("Couldn't make the save file: " + (e && e.message ? e.message : e), "err");
    }).then(function () { busy(false); });
  }

  function load(file) {
    if (!file) return;
    busy(true); setStatus("Loading " + file.name + "…");
    file.text().then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Free Games For All save file."); }
      return applySave(data).then(function () { return data; });
    }).then(function (data) {
      var when = data.savedAt ? new Date(data.savedAt).toLocaleDateString() : "";
      setStatus("Loaded your saves" + (when ? " from " + when : "") + ". Reloading the arcade…", "ok");
      setTimeout(function () { location.hash = ""; location.reload(); }, 1400);
    }).catch(function (e) {
      window.__fgfaRestoring = false;
      setStatus((e && e.message) ? e.message : "Couldn't load that file.", "err");
      busy(false);
    });
  }

  function open() {
    // Games hold their save databases open while running, so saving happens from the game list.
    if (location.hash.replace("#", "")) location.hash = "";
    $("saves-last").textContent = lastBackupText();
    setStatus("");
    var d = $("saves");
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
  var started = false;
  function init() {
    if (started || !$("saves")) return; started = true;
    $("saves-btn").addEventListener("click", open);
    $("saves-close").addEventListener("click", function () { $("saves").close(); });
    $("saves").addEventListener("click", function (e) { if (e.target === $("saves")) $("saves").close(); });
    $("saves-download").addEventListener("click", download);
    $("saves-load").addEventListener("click", function () { $("saves-file").click(); });
    $("saves-file").addEventListener("change", function (e) { load(e.target.files[0]); e.target.value = ""; });
  }

  // Exposed for testing.
  window.FGFASaves = { buildSave: buildSave, applySave: applySave };
})();
