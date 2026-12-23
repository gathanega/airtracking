/* AirTracking - fungsi bersama untuk halaman publik (index.html) dan admin (admin.html) */
(function () {
  var C = window.AIR_CONFIG || {}, BASE = (C.API_BASE || '').replace(/\/$/, '');
  var K = ['ph', 'ec', 'tds', 'do', 'temp', 'turb'];
  // Nilai awal; diganti oleh GET /api/public/limits bila server terjangkau.
  var LIM = {
    ph: { name: 'pH', unit: '', lo: 6.5, hi: 8.5, sides: 'lh', dec: 2 }, ec: { name: 'EC', unit: 'µS/cm', lo: 0, hi: 1500, sides: 'h', dec: 0 },
    tds: { name: 'TDS', unit: 'ppm', lo: 0, hi: 500, sides: 'h', dec: 0 }, do: { name: 'DO', unit: 'mg/L', lo: 5, hi: 14, sides: 'l', dec: 2 },
    temp: { name: 'Suhu', unit: '°C', lo: 20, hi: 32, sides: 'lh', dec: 1 }, turb: { name: 'Kekeruhan', unit: 'NTU', lo: 0, hi: 5, sides: 'h', dec: 1 }
  };
  var ST = { ok: ['✓', 'Normal'], warn: ['!', 'Waspada'], crit: ['▲', 'Di luar rentang'] };

  function title(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function status(k, v) {
    if (v == null) return null;
    var p = LIM[k]; if (v < p.lo || v > p.hi) return 'crit';
    var m = (p.hi - p.lo) * .1;
    if ((p.sides.indexOf('l') >= 0 && v < p.lo + m) || (p.sides.indexOf('h') >= 0 && v > p.hi - m)) return 'warn';
    return 'ok';
  }
  function fmt(k, v) { return v == null ? '–' : Number(v).toFixed(LIM[k].dec); }
  function dt(t) { return new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':'); }
  function dd(t) { return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); }
  function ago(t) {
    if (!t) return 'belum pernah kirim data';
    var m = Math.round((Date.now() - new Date(t)) / 60000);
    return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hari lalu';
  }
  function worst(st) { var r = 'ok'; K.forEach(function (k) { if (st && st[k] === 'crit') r = 'crit'; else if (st && st[k] === 'warn' && r !== 'crit') r = 'warn'; }); return r; }
  function copy(text, btn) {
    var done = function () { var o = btn.textContent; btn.textContent = 'Tersalin'; setTimeout(function () { btn.textContent = o; }, 1300); };
    var fb = function () { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { } t.remove(); };
    try { navigator.clipboard.writeText(text).then(done, fb); } catch (e) { fb(); }
  }
  function origin() { return BASE || (location.protocol.indexOf('http') === 0 ? location.origin : 'https://DOMAIN-ANDA'); }

  function api(path, opt) {
    opt = opt || {};
    var h = { 'Content-Type': 'application/json' };
    if (opt.token) h.Authorization = 'Bearer ' + opt.token;
    return fetch(BASE + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined }).then(function (r) {
      return r.text().then(function (t) {
        var j; try { j = t ? JSON.parse(t) : {}; } catch (e) { var er = new Error('Server tidak membalas JSON'); er.net = true; throw er; }
        if (!r.ok) { var e2 = new Error(typeof j.detail === 'string' ? j.detail : 'Permintaan gagal (' + r.status + ')'); e2.status = r.status; throw e2; }
        return j;
      });
    }, function () { var e = new Error('Server tidak terjangkau'); e.net = true; throw e; });
  }

  // Layar muat: tutup setelah data halaman siap (minimal tampil 700 ms agar animasi terlihat).
  var mulaiMuat = Date.now();
  function hidePreloader() {
    var p = document.getElementById('preloader');
    if (!p) return;
    var sisa = Math.max(0, 700 - (Date.now() - mulaiMuat));
    setTimeout(function () {
      p.classList.add('is-hidden');
      setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 600);
    }, sisa);
  }

  window.AT = { title: title, K: K, LIM: LIM, ST: ST, esc: esc, status: status, fmt: fmt, dt: dt, dd: dd, ago: ago, worst: worst, copy: copy, origin: origin, api: api, BASE: BASE, hidePreloader: hidePreloader };
})();
