(function () {
'use strict';
var D = window.JCV_D;
var ACC = window.JCV_ACC || null, NOTE = window.JCV_NOTE || '';
/* Enlace de Némesis (la aplicación de la Generalitat donde se piden las ofertas). Vacío = el botón no se muestra. */
var NEMESIS_URL = window.JCV_NEMESIS !== undefined ? window.JCV_NEMESIS : 'https://gvlogin.gva.es/gvlogin/login.xhtml?app=NEMESIS&url=https%3A%2F%2Fnemesis.gva.es%2Fnemesis';
var NEM = /^https:\/\//.test(NEMESIS_URL) ? NEMESIS_URL : '';
/* Acceso gratuito para todos hasta final de 2026; desde 2027, 9,99 € por todo el año 2027. */
var GRATIS_FIN = new Date('2027-01-01T00:00:00+01:00');
/* Canal de Telegram con los avisos de cada convocatoria */
var TELEGRAM_URL = 'https://t.me/justiciacv_avisos';
/* Prueba cerrada de Google Play: enlace para que los testers añadidos se unan */
var PLAY_TEST_URL = 'https://play.google.com/apps/testing/io.github.docentscv.justiciacv';
var PLAY_URL = 'https://play.google.com/store/apps/details?id=io.github.docentscv.justiciacv';
var ES_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
var TG_ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.9 4.3 18.7 19.4c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13 1.4 11.5c-1-.3-1-1 .2-1.5L20.6 2.7c.9-.3 1.6.2 1.3 1.6z"/></svg>';

/* ---------- utilidades ---------- */
var $ = function (s, el) { return (el || document).querySelector(s); };
var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
var MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
var MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function fmtD(iso) { var p = iso.split('-').map(Number); return p[2] + ' ' + MES[p[1] - 1] + ' ' + p[0]; }
function fmtDL(dt) { return DIAS[dt.getDay()] + ' ' + dt.getDate() + ' de ' + MESL[dt.getMonth()]; }
function addDays(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d; }
function norm(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function sentence(s) { s = s.toLowerCase().replace(/\b(vsm|rpt|ccoo|tsj|sct|laj|stto|ti)\b/g, function (m) { return m.toUpperCase(); }); return s.charAt(0).toUpperCase() + s.slice(1); }
function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
var store = {
  get: function (k, d) { try { var v = localStorage.getItem('jcv.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem('jcv.' + k, JSON.stringify(v)); } catch (e) {} }
};
function debounce(f, ms) { var t; return function () { clearTimeout(t); t = setTimeout(f, ms); }; }
/* Vuelta de Stripe: ?pago=ok o ?pago=cancelado → se quita de la dirección y se abre Mi cuenta */
var PAGO = null, PAGO_ESPERA = 0;
(function () {
  try {
    var m = /[?&]pago=(ok|cancelado)(?:&|$)/.exec(location.search || '');
    if (!m) return;
    PAGO = m[1];
    history.replaceState(null, '', location.pathname + '#cuenta');
  } catch (e) {}
})();
/* Origen: ¿se usa desde la app de Android, el icono del iPhone o la web? y de qué enlace vino (?o=telegram). Lo ve el administrador. */
var EN_APP = false;
(function () {
  try {
    if (/^android-app:\/\/io\.github\.docentscv\.justiciacv/.test(document.referrer || '')) sessionStorage.setItem('jcv.app', '1');
    EN_APP = sessionStorage.getItem('jcv.app') === '1';
  } catch (e) {}
  try {
    var m = /[?&]o=([a-z0-9_-]{1,30})(?:&|$)/i.exec(location.search || '');
    if (!m) return;
    if (!store.get('o', '')) store.set('o', m[1].toLowerCase());
    var q = (location.search || '').replace(/([?&])o=[^&]*&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + q + location.hash);
  } catch (e) {}
})();
function origen() {
  var solo = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (EN_APP) return 'app_android';
  if (solo && (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.standalone === true)) return 'iphone_icono';
  if (solo && /Android/.test(navigator.userAgent)) return 'app_android';
  return solo ? 'web_instalada' : 'web';
}
var ORIGEN_HECHO = false;
/* Invitaciones: el enlace …/justiciacv/?inv=CODIGO guarda el código en este navegador hasta que la persona termina su alta. */
var INV_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/, INV_NUEVO = false;
(function () {
  try {
    var m = /[?&]inv=([A-Za-z0-9]{6})(?:&|$)/.exec(location.search || '');
    if (!m) return;
    var c = m[1].toUpperCase();
    if (INV_RE.test(c)) { store.set('inv', c); INV_NUEVO = true; }
    var q = (location.search || '').replace(/([?&])inv=[^&]*&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + q + (location.hash || '#cuenta'));
  } catch (e) {}
})();

/* ---------- datos ---------- */
var CUN = ['Tramitación', 'Gestión', 'Auxilio Judicial', 'Médicos Forenses', 'Facultativos', 'Ayudantes de laboratorio', 'Otros'];
var CUC = ['TPA', 'GPA', 'AJ', 'MF', 'FE', 'AL', 'OTRO'];
var CUCHIPS = [[0, 'Tramitación'], [1, 'Gestión'], [2, 'Auxilio'], [3, 'Forenses']];
var TIP = [{ n: 'Vacante', cls: 'vac', v: '--c-vac' }, { n: 'Sustitución', cls: 'sus', v: '--c-sus' }, { n: 'Refuerzo', cls: 'ref', v: '--c-ref' }];
var offers = D.of.map(function (r) {
  var o = { c: r[0], id: r[1], cu: r[2], centro: D.centros[r[3]], pob: D.pobs[r[4]], pi: r[4], prov: D.provs[r[4]], tipo: r[5], obs: D.obs[r[6]], a: r[7] };
  o.s = norm(o.pob + ' ' + o.centro + ' ' + o.obs + ' ' + o.id + ' ' + o.prov);
  o.pob = o.pob.replace('Castelló de la Plana/Castellón de la Plana', 'Castelló de la Plana');
  return o;
});
var provW = null; D.sem.forEach(function (w) { if (w.prov) provW = w; });   /* convocatoria con solo el listado provisional (viernes) */
var weeks = D.sem.filter(function (w) { return !w.prov; }), last = weeks[weeks.length - 1];
var allOffers = offers, TOPC = provW ? provW.c : last.c;                      /* semana "actual": la provisional si la hay */
if (provW) offers = offers.filter(function (o) { return o.c !== provW.c; });   /* las cifras e historiales solo usan semanas con adjudicación */
var GO_NEM = false;
var wk = {}; weeks.forEach(function (w) { wk[w.c] = w; });
var PROVS = ['Alicante', 'Castellón', 'Valencia'];
var STATS = {
  tipos: [{ i: 1, n: 279, v: 68 }, { i: 0, n: 186, v: 15 }, { i: 2, n: 52, v: 0 }],
  grupos: [{ g: 1, n: 127, v: 16 }, { g: 2, n: 109, v: 13 }, { g: 3, n: 178, v: 32 }, { g: 4, n: 118, v: 27 }],
  casos: 536, salen: 532, vuelven: 88, g34: 59, g34aG2: 51,
  pidenAlguna: 861, personas: 5395, regulares: 165
};
var favs = new Set(store.get('favs', []));
function saveFavs() { store.set('favs', Array.from(favs)); }
var F = { conv: 'last', cu: 'all', prov: 'all', tipo: 'all', q: '', mine: false, pob: null, shown: 24 };
var Z = { win: 8, cu: 'all', all: false };
var P = store.get('pos', { cu: 2, g: 3, pos: 300, per: 'todas' });

/* ---------- tooltip y gráficos ---------- */
var tip = $('#tip'), redraws = [];
function showTip(html, x, y) {
  tip.innerHTML = html; tip.style.opacity = 1;
  var r = tip.getBoundingClientRect(), L = x + 14, T = y + 14;
  if (L + r.width > innerWidth - 8) L = x - r.width - 14;
  if (T + r.height > innerHeight - 8) T = y - r.height - 14;
  tip.style.left = Math.max(8, L) + 'px'; tip.style.top = Math.max(8, T) + 'px';
}
function hideTip() { tip.style.opacity = 0; }
window.addEventListener('scroll', hideTip, { passive: true });
function nice(max) {
  var steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000], t = 1000;
  for (var i = 0; i < steps.length; i++) { if (max / steps[i] <= 4) { t = steps[i]; break; } }
  return { t: t, m: Math.ceil(max / t) * t };
}
function stackChart(host, o) {
  function draw() {
    var W = Math.max(260, host.clientWidth), H = o.h || 210, m = { l: 36, r: 4, t: 8, b: 24 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b, n = o.data.length, st = iw / n, bw = Math.max(3, Math.min(26, st * 0.72));
    var tot = function (d) { return o.series.reduce(function (s, x) { return s + (x.v(d) || 0); }, 0); };
    var nm = nice(Math.max(1, Math.max.apply(null, o.data.map(tot))));
    var y = function (v) { return m.t + ih - (v / nm.m) * ih; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label) + '">';
    for (var v = 0; v <= nm.m; v += nm.t) {
      s += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    o.data.forEach(function (d, i) {
      var x = m.l + st * i + (st - bw) / 2, acc = 0;
      o.series.forEach(function (se) {
        var val = se.v(d) || 0; if (val <= 0) return;
        var y0 = y(acc + val), h = y(acc) - y0; acc += val;
        s += '<rect x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h - 1.5).toFixed(1) + '" rx="2" style="fill:var(' + se.c + ')"/>';
      });
      var lb = o.xl(i, d);
      if (lb) s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + lb + '</text>';
      s += '<rect class="hit" data-i="' + i + '" x="' + (m.l + st * i).toFixed(1) + '" y="' + m.t + '" width="' + st.toFixed(1) + '" height="' + ih + '" fill="transparent"/>';
    });
    host.innerHTML = s + '</svg>';
    $$('.hit', host).forEach(function (r) {
      var i = +r.dataset.i, go = function (e) { showTip(o.tip(o.data[i]), e.clientX, e.clientY); };
      r.addEventListener('pointermove', go); r.addEventListener('pointerdown', go); r.addEventListener('pointerleave', hideTip);
    });
  }
  draw(); redraws.push(draw);
}
function legend(items) {
  return '<div class="legend">' + items.map(function (i) { return '<span><i class="sw" style="background:var(' + i.c + ')"></i>' + esc(i.n) + '</span>'; }).join('') + '</div>';
}
function tableToggle(id, head, rows) {
  var t = '<div class="tbl-wrap"><table class="t"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td class="num">' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  return '<button class="btn small" type="button" data-tbl="' + id + '" aria-expanded="false" style="margin-top:10px">Ver como tabla</button><div id="' + id + '" hidden>' + t + '</div>';
}
function bindTables(root) {
  $$('button[data-tbl]', root).forEach(function (b) {
    b.addEventListener('click', function () {
      var el = document.getElementById(b.dataset.tbl), open = el.hidden;
      el.hidden = !open; b.setAttribute('aria-expanded', open); b.textContent = open ? 'Ocultar tabla' : 'Ver como tabla';
    });
  });
}
function tipRows(rows) { return rows.map(function (r) { return '<div class="tr"><span>' + r[0] + '</span><b class="num">' + r[1] + '</b></div>'; }).join(''); }

/* ---------- piezas comunes ---------- */
function pillTipo(i) { var t = TIP[i]; return '<span class="pill"><i class="dot d-' + t.cls + '"></i>' + t.n + '</span>'; }
function starBtn(pob) {
  var on = favs.has(pob);
  return '<button class="star" type="button" data-fav="' + esc(pob) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Quitar ' : 'Marcar ') + esc(pob) + ' como mi zona" title="Mi zona"><svg width="20" height="20" viewBox="0 0 24 24" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></button>';
}
function bindFavs(root, rerender) {
  $$('button[data-fav]', root).forEach(function (b) {
    b.addEventListener('click', function () {
      var p = b.dataset.fav; if (favs.has(p)) favs['delete'](p); else favs.add(p); saveFavs(); pushFav(p, favs.has(p)); rerender();
    });
  });
}
function resPill(o) {
  return provW && o.c === provW.c ? '<span class="pill">Provisional · aún sin adjudicar</span>' : o.a > 0 ? '<span class="pill ok">Adjudicada · grupo ' + o.a + '</span>' : o.a === 0 ? '<span class="pill warn">Sin cubrir</span>' : '<span class="pill">Sin dato de adjudicación</span>';
}
function offerCard(o, extra) {
  var det = o.obs ? sentence(o.obs) : '';
  if (o.tipo === 2) { var m = o.obs.match(/(\d{2})-(\d{2})-(\d{4})/); if (m) det = 'Hasta el ' + m[1] + '/' + m[2] + '/' + m[3] + ', con posibles prórrogas'; }
  var res = resPill(o);
  return '<article class="offer"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><div class="row">' + pillTipo(o.tipo) + '<span class="pill">' + CUN[o.cu] + '</span></div>' + starBtn(o.pob) + '</div>' +
    '<h3>' + esc(o.centro) + '</h3><div class="where"><span>' + esc(o.pob) + '</span>' + (o.prov !== 'Sin provincia' ? '<span>· ' + o.prov + '</span>' : '') + (extra ? '<span>· ' + extra + '</span>' : '') + '</div>' +
    (det ? '<p class="hint">' + esc(det) + '</p>' : '') +
    '<div class="foot"><span>' + res + '</span><span class="num">Conv. ' + o.c + '/2026 · <span class="mono">' + o.id + '</span></span></div>' +
    '<div class="row"><button class="btn small" type="button" data-ruta="' + o.c + '-' + o.id + '">' + RUTA_ICO + 'Mapa · distancia desde casa</button></div></article>';
}

/* ---------- vistas ---------- */
function pulseChart(host) {
  function draw() {
    var W = Math.max(240, host.clientWidth), H = 74, n = weeks.length, st = W / n, bw = Math.max(2, st * 0.62);
    var mx = Math.max.apply(null, weeks.map(function (w) { return w.of; }));
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ofertas por semana, convocatorias 1 a ' + last.c + '">';
    weeks.forEach(function (w, i) {
      var h = Math.max(3, (w.of / mx) * (H - 14)), x = st * i + (st - bw) / 2, cur = i === n - 1;
      s += '<rect x="' + x.toFixed(1) + '" y="' + (H - 12 - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" style="fill:' + (cur ? 'var(--c-sus)' : 'var(--brand)') + ';opacity:' + (cur ? 1 : 0.28 + 0.5 * (i / n)) + '"/>';
    });
    s += '<text x="0" y="' + (H - 1) + '">sem. 1</text><text x="' + W + '" y="' + (H - 1) + '" text-anchor="end">sem. ' + last.c + '</text></svg>';
    host.innerHTML = s;
  }
  draw(); redraws.push(draw);
}
function nextConv() {
  var d = new Date(last.f + 'T12:00:00'), add = (5 - d.getDay() + 7) % 7 || 7; // próximo viernes
  var pub = addDays(last.f, add), lun = new Date(pub); lun.setDate(lun.getDate() + 3); var mar = new Date(pub); mar.setDate(mar.getDate() + 4);
  var now = new Date(), dias = Math.round((new Date(mar.getFullYear(), mar.getMonth(), mar.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000); // días naturales hasta el martes de la convocatoria
  return { n: last.c + 1, pub: pub, lun: lun, mar: mar, dias: dias };
}
function provCard() {
  var lun = addDays(provW.f, 3), mar = addDays(provW.f, 4), ab = plazoAbierto();
  var chip = ab === true ? '<span class="pill ok">Plazo abierto ahora</span>' : '';
  return '<div class="card" id="prov-card"><p class="eyebrow">Convocatoria ' + provW.c + ' · listado provisional</p><div class="next-d" style="margin-top:6px">' + provW.of + ' ofertas publicadas</div>' +
    '<p class="hint">Publicadas el ' + fmtD(provW.f) + '. Todavía no hay adjudicación: las peticiones se hacen en Némesis del ' + fmtDL(lun) + ' a las 10:00 al ' + fmtDL(mar) + ' a las 9:59, y se adjudica ese martes. ' + chip + '</p>' +
    '<div class="row" style="margin-top:12px"><a class="btn primary" href="#ofertas">Ver las ofertas</a><a class="btn" href="#mapa">Verlas en el mapa</a>' + (NEM ? '<a class="btn" href="#cuenta" id="prov-pedir">Pedir plaza</a>' : '') + '</div></div>';
}
/* ---- Seguimiento personalizado: lo primero de Inicio. Sin cuenta, invita a crearla; con cuenta, los 3 pasos (nombre, avisos, Telegram). ---- */
var GO_AL = false;
var SEG_PROS = [['📍', 'Tu puesto cada semana', 'Tu grupo, tu lugar y cuánta gente tienes delante.'], ['🏠', 'Ofertas cerca de tu casa', 'Con los kilómetros y el tiempo hasta cada plaza.'], ['🔔', 'Avisos al momento', 'En el móvil y por Telegram, el viernes y el martes.']];
function segHero() {
  if (!ACC) return '';
  var on = !!(ACC.loggedIn && ACC.loggedIn());
  if (on) return '<section class="seg-hero" id="seg-hero" aria-live="polite"><p class="seg-eye">⭐ Tu seguimiento personalizado</p><p class="seg-lead" style="margin:6px 0 0">Comprobando qué tienes activado…</p></section>';
  return '<section class="seg-hero" id="seg-hero"><p class="seg-eye">⭐ Lo más importante · gratis todo 2026</p>' +
    '<h2 class="seg-h">Activa tu seguimiento personalizado</h2>' +
    '<p class="seg-lead">Escribe tu nombre una vez y JusticiaCV te sigue en la bolsa cada semana. Tú no tienes que buscar nada: te avisamos cuando hay algo para ti.</p>' +
    '<div class="seg-pros">' + SEG_PROS.map(function (p) { return '<div><span class="seg-ico" aria-hidden="true">' + p[0] + '</span><b>' + p[1] + '</b><span>' + p[2] + '</span></div>'; }).join('') + '</div>' +
    '<div class="row" style="margin-top:16px"><a class="btn seg-cta" href="#cuenta" id="seg-alta">Activar mi seguimiento gratis</a><a class="btn seg-sec" href="#cuenta" id="seg-in">Ya tengo cuenta</a></div>' +
    '<p class="seg-note">Solo necesitas tu correo. Un minuto.</p></section>';
}
function segFill() {
  var box = $('#seg-hero'); if (!box) return;
  var a = $('#seg-alta', box), i = $('#seg-in', box);
  if (a) a.addEventListener('click', function () { A.mode = 'up'; A.view = 'main'; });
  if (i) i.addEventListener('click', function () { A.mode = 'in'; A.view = 'main'; });
  if (!(ACC && ACC.loggedIn && ACC.loggedIn())) return;
  Promise.all([
    A.me ? Promise.resolve(A.me) : ACC.me().then(function (m) { A.me = m; return m; }),
    pushSoportado() ? pushActual() : Promise.resolve(null),
    ACC.miTelegram ? ACC.miTelegram().then(function (x) { return x && x[0]; }, function () { return null; }) : Promise.resolve(null)
  ]).then(function (r) {
    if (!box.isConnected) return;
    var me = r[0] || {}, conNombre = !!(me.listas && me.listas.length), push = !!r[1], tg = r[2], tgOk = !!(tg && tg.conectado);
    var tgUrl = tg && tg.token ? 'https://t.me/' + TG_BOT + '?start=' + tg.token : '';
    var pasos = [
      { ok: conNombre, t: 'Escribe tu nombre', d: 'Para encontrar tu fila en la bolsa: tu cuerpo, tu grupo y tu puesto.', b: '<a class="btn seg-cta small" href="#cuenta" data-seg="main">Poner mi nombre</a>' },
      { ok: push, t: 'Activa los avisos en este móvil', d: pushSoportado() ? 'Te llega una notificación cuando salen ofertas cerca de ti y tras cada adjudicación.' : (esIos() ? 'En iPhone: Compartir → Añadir a pantalla de inicio, y abre JusticiaCV desde ese icono.' : 'Este navegador no permite avisos: usa la app de Android o Chrome.'), b: pushSoportado() ? '<a class="btn seg-cta small" href="#cuenta" data-seg="ajustes">Activar avisos</a>' : '' },
      { ok: tgOk, t: 'Activa tus avisos en Telegram', d: 'Pulsa el botón y en Telegram dale a «Iniciar». Nada más.', b: tgUrl ? '<a class="btn seg-tg small" href="' + esc(tgUrl) + '" target="_blank" rel="noopener noreferrer" id="seg-tg">' + TG_ICO + 'Activar en Telegram</a>' : '' }
    ];
    var hechos = pasos.filter(function (p) { return p.ok; }).length;
    if (hechos === pasos.length) {
      box.className = 'seg-hero seg-done';
      box.innerHTML = '<div class="sec-h"><div><p class="seg-eye">✅ Tu seguimiento personalizado está activo</p><p class="seg-lead" style="margin:6px 0 0">Te avisaremos en el móvil y por Telegram cada viernes y cada martes.</p></div><a class="btn seg-sec small" href="#cuenta" data-seg="main">Ver mi puesto</a></div>';
    } else {
      box.innerHTML = '<p class="seg-eye">⭐ Lo más importante</p><h2 class="seg-h">Completa tu seguimiento personalizado</h2>' +
        '<div class="seg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="3" aria-valuenow="' + hechos + '" aria-label="Pasos completados"><i style="width:' + Math.max(6, hechos / 3 * 100) + '%"></i></div>' +
        '<p class="seg-lead">' + hechos + ' de 3 pasos hechos. Con los tres, no se te escapa ninguna oferta.</p>' +
        '<ol class="seg-pasos">' + pasos.map(function (p, n) {
          return '<li class="' + (p.ok ? 'ok' : '') + '"><span class="seg-n" aria-hidden="true">' + (p.ok ? '✓' : n + 1) + '</span><div><b>' + p.t + '</b>' + (p.ok ? '<span class="seg-hecho">Hecho</span>' : '<span>' + p.d + '</span>' + (p.b ? '<div style="margin-top:8px">' + p.b + '</div>' : '')) + '</div></li>';
        }).join('') + '</ol>';
    }
    $$('[data-seg]', box).forEach(function (el) { el.addEventListener('click', function (e) { e.preventDefault(); if (el.dataset.seg === 'ajustes') GO_AL = true; goCuenta(el.dataset.seg); }); });
    var t = $('#seg-tg', box);
    if (t) t.addEventListener('click', function () { box.dataset.tgEspera = '1'; });
  }, function () { box.remove(); });
}
document.addEventListener('visibilitychange', function () { var b = $('#seg-hero'); if (document.visibilityState === 'visible' && b && b.dataset.tgEspera) { delete b.dataset.tgEspera; segFill(); } });
function viewInicio() {
  var w = last, cub = w.adj, sin = w.of - cub;
  var nx = nextConv();
  var cd = nx.dias > 1 ? 'Faltan ' + nx.dias + ' días' : nx.dias === 1 ? 'Es mañana' : nx.dias === 0 ? 'Es hoy' : 'Debería estar publicada';
  var segs = [[w.v, 'vac'], [w.s, 'sus'], [w.r, 'ref']].filter(function (x) { return x[0] > 0; }).map(function (x) { return '<i class="s-' + x[1] + '" style="flex:' + x[0] + '"></i>'; }).join('');
  var mine = Array.from(favs);
  var mineOffers = allOffers.filter(function (o) { return o.c === TOPC && favs.has(o.pob); });
  var mineHtml = mine.length ? (mineOffers.length ? '<div class="offers" style="margin-top:12px">' + mineOffers.map(function (o) { return offerCard(o); }).join('') + '</div>' : '<p class="hint" style="margin-top:8px">Esta semana no hay ofertas en ' + mine.map(esc).join(', ') + '.</p>') : '<p class="hint" style="margin-top:8px">Marca con la estrella una población en <a href="#ofertas">Ofertas</a> o <a href="#zonas">Zonas</a> y verás aquí sus ofertas de la semana.</p>';
  return segHero() + '<section class="hero"><div class="hero-t"><p class="eyebrow">Justicia · Comunitat Valenciana</p>' +
    '<h1>Qué hay esta semana y hasta dónde llega la lista</h1>' +
    '<p class="lead">Ofertas y adjudicaciones reales de los listados oficiales, ordenadas para consultarlas en un minuto. Sin nombres ni DNI.</p>' +
    '<div class="row"><a class="btn primary" href="#ofertas">Ver las ofertas de la semana</a><a class="btn" href="#cuenta">Ver mi puesto</a></div>' +
    '<div><div class="chart" id="pulse" style="max-width:520px"></div><p class="hint">Ofertas de cada una de las ' + weeks.length + ' semanas con datos</p></div></div>' +
    '<div class="card"><div class="week-h"><h2>Convocatoria ' + w.c + '/2026</h2><span class="muted num">' + fmtD(w.f) + '</span></div>' +
    '<p class="hint">La última publicada con adjudicación</p>' +
    '<div class="kpis"><div class="kpi"><b class="num">' + w.of + '</b><span>ofertas</span></div><div class="kpi"><b class="num">' + cub + '</b><span>adjudicadas</span></div><div class="kpi"><b class="num">' + sin + '</b><span>sin cubrir</span></div></div>' +
    '<div class="seg" aria-hidden="true">' + segs + '</div>' +
    '<div class="legend" style="margin-top:10px"><span><i class="dot d-vac"></i>Vacantes ' + w.v + '</span><span><i class="dot d-sus"></i>Sustituciones ' + w.s + '</span><span><i class="dot d-ref"></i>Refuerzos ' + w.r + '</span></div>' +
    '<div style="margin-top:14px"><a class="btn small" href="#ofertas">Ver las ' + w.of + ' ofertas</a></div></div></section>' +
    '<section class="grid2">' + (provW ? provCard() : '<div class="card"><p class="eyebrow">Próxima convocatoria (estimación)</p><div class="next-d" style="margin-top:6px">' + nx.n + '/2026 · ' + fmtDL(nx.mar) + '</div><p class="hint">' + cd + '. No hay calendario oficial por adelantado: la fecha sale del ritmo de las últimas semanas.</p>' +
    '<div class="cycle"><div><b>' + fmtDL(nx.pub).split(' ')[0] + ' por la tarde</b>Listado provisional de ofertas</div><div><b>' + fmtDL(nx.lun).split(' ')[0] + ' 10:00 a ' + fmtDL(nx.mar).split(' ')[0] + ' 9:59</b>Peticiones en Némesis con certificado digital</div><div><b>' + fmtDL(nx.mar).split(' ')[0] + '</b>Adjudicación por orden de lista</div></div></div>') +
    '<div class="card"><div class="sec-h"><h2>Tus zonas</h2><a class="btn small" href="#zonas">Elegir zonas</a></div>' + mineHtml + '</div></section>' +
    '<section class="card" id="tg-card"><div class="sec-h"><div><p class="eyebrow">Canal de Telegram</p><h3 style="margin-top:4px">Te avisamos de cada convocatoria</h3><p class="hint">Cuando sale el listado provisional del viernes y cuando se publica la adjudicación del martes, con el resumen y los enlaces. Sin spam y sin tener que entrar en la web.</p></div>' +
    '<a class="btn primary" href="' + TELEGRAM_URL + '" target="_blank" rel="noopener noreferrer">' + TG_ICO + 'Unirme al canal</a></div></section>';
}
function afterInicio() { segFill(); var pp = $('#prov-pedir'); if (pp) pp.addEventListener('click', function () { GO_NEM = true; }); pulseChart($('#pulse')); bindFavs($('#view'), function () { render(); }); }

function filtered() {
  var q = norm(F.q).split(/\s+/).filter(Boolean);
  return allOffers.filter(function (o) {
    if (F.conv === 'last' ? o.c !== TOPC : F.conv !== 'all' && o.c !== +F.conv) return false;
    if (F.cu !== 'all' && o.cu !== +F.cu) return false;
    if (F.prov !== 'all' && o.prov !== F.prov) return false;
    if (F.tipo !== 'all' && o.tipo !== +F.tipo) return false;
    if (F.pob && o.pob !== F.pob) return false;
    if (F.mine && !favs.has(o.pob)) return false;
    for (var i = 0; i < q.length; i++) if (o.s.indexOf(q[i]) < 0) return false;
    return true;
  }).sort(function (a, b) { return b.c - a.c || a.pob.localeCompare(b.pob); });
}
function chipRow(name, items, cur) {
  return '<div class="row" role="group" aria-label="' + name + '">' + items.map(function (it) {
    return '<button class="chip" type="button" data-k="' + name + '" data-v="' + it[0] + '" aria-pressed="' + (String(cur) === String(it[0])) + '">' + (it[2] || '') + esc(it[1]) + '</button>';
  }).join('') + '</div>';
}
function viewOfertas() {
  var convOpts = '<option value="last"' + (F.conv === 'last' ? ' selected' : '') + '>' + (provW ? 'Provisional · ' + provW.c + '/2026 (' + fmtD(provW.f) + ')' : 'Última · ' + last.c + '/2026 (' + fmtD(last.f) + ')') + '</option><option value="all"' + (F.conv === 'all' ? ' selected' : '') + '>Todas las semanas</option>' +
    weeks.slice().reverse().map(function (w) { return '<option value="' + w.c + '"' + (String(F.conv) === String(w.c) ? ' selected' : '') + '>' + w.c + '/2026 · ' + fmtD(w.f) + '</option>'; }).join('');
  var list = filtered(), shown = list.slice(0, F.shown);
  return '<section class="card filters"><div class="sec-h"><h2>Ofertas</h2><span class="hint" id="count"></span></div>' +
    '<div class="grid2" style="gap:12px"><div class="field"><label for="f-conv">Semana</label><select class="input" id="f-conv">' + convOpts + '</select></div>' +
    '<div class="field"><label for="f-q">Buscar</label><input class="input" id="f-q" type="search" placeholder="Población, juzgado, causa…" value="' + esc(F.q) + '" autocomplete="off"></div></div>' +
    '<div class="field"><label>Cuerpo</label>' + chipRow('cu', [['all', 'Todos']].concat(CUCHIPS), F.cu) + '</div>' +
    '<div class="field"><label>Provincia</label>' + chipRow('prov', [['all', 'Todas']].concat(PROVS.map(function (p) { return [p, p]; })), F.prov) + '</div>' +
    '<div class="field"><label>Tipo de oferta</label>' + chipRow('tipo', [['all', 'Todos']].concat(TIP.map(function (t, i) { return [i, t.n, '<i class="dot d-' + t.cls + '"></i>']; })), F.tipo) + '</div>' +
    '<div class="row"><button class="chip" type="button" id="f-mine" aria-pressed="' + F.mine + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>Solo mis zonas' + (favs.size ? ' (' + favs.size + ')' : '') + '</button>' +
    (F.pob ? '<button class="chip" type="button" id="f-pob" aria-pressed="true">Población: ' + esc(F.pob) + ' ✕</button>' : '') +
    '<button class="chip" type="button" id="f-reset">Limpiar filtros</button></div></section>' +
    '<section id="results"></section>';
}
function renderResults() {
  var list = filtered(), shown = list.slice(0, F.shown), host = $('#results');
  if (!host) return;
  $('#count').textContent = list.length + (list.length === 1 ? ' oferta' : ' ofertas');
  host.innerHTML = list.length ? '<div class="offers">' + shown.map(function (o) { return offerCard(o); }).join('') + '</div>' + (list.length > shown.length ? '<div class="row" style="justify-content:center;margin-top:16px"><button class="btn" id="more">Mostrar más (' + (list.length - shown.length) + ' restantes)</button></div>' : '') : '<div class="card empty">No hay ofertas con estos filtros. Prueba con otra semana o quita algún filtro.</div>';
  var more = $('#more'); if (more) more.addEventListener('click', function () { F.shown += 24; renderResults(); });
  bindFavs(host, function () { renderResults(); });
}
function afterOfertas() {
  var v = $('#view');
  $('#f-conv').addEventListener('change', function (e) { F.conv = e.target.value; F.shown = 24; renderResults(); });
  $('#f-q').addEventListener('input', debounce(function () { F.q = $('#f-q').value; F.shown = 24; renderResults(); }, 150));
  $$('.chip[data-k]', v).forEach(function (b) {
    b.addEventListener('click', function () {
      F[b.dataset.k] = b.dataset.v; F.shown = 24;
      $$('.chip[data-k="' + b.dataset.k + '"]', v).forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.v) === String(F[b.dataset.k])); });
      renderResults();
    });
  });
  $('#f-mine').addEventListener('click', function () { F.mine = !F.mine; $('#f-mine').setAttribute('aria-pressed', F.mine); renderResults(); });
  var pb = $('#f-pob'); if (pb) pb.addEventListener('click', function () { F.pob = null; render(); });
  $('#f-reset').addEventListener('click', function () { F = { conv: 'last', cu: 'all', prov: 'all', tipo: 'all', q: '', mine: false, pob: null, shown: 24 }; render(); });
  renderResults();
}

function zonaStats() {
  var from = Z.win >= 99 ? 0 : last.c - Z.win + 1, m = {};
  offers.forEach(function (o) {
    if (o.c < from) return; if (Z.cu !== 'all' && o.cu !== +Z.cu) return;
    var z = m[o.pob] || (m[o.pob] = { n: o.pob, prov: o.prov, t: [0, 0, 0], tot: 0 });
    z.t[o.tipo]++; z.tot++;
  });
  return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.tot - a.tot || a.n.localeCompare(b.n); });
}
function viewZonas() {
  var rows = zonaStats(), mx = rows.length ? rows[0].tot : 1, totW = Z.win >= 99 ? weeks.length : Z.win;
  var shown = Z.all ? rows : rows.slice(0, 20);
  var provT = PROVS.map(function (p) { var t = [0, 0, 0]; rows.forEach(function (r) { if (r.prov === p) r.t.forEach(function (v, i) { t[i] += v; }); }); return { p: p, t: t, tot: t[0] + t[1] + t[2] }; });
  var pm = Math.max.apply(null, provT.map(function (x) { return x.tot; })) || 1;
  var bar = function (t, m) { return '<div class="zbar">' + t.map(function (v, i) { return v ? '<i style="flex:' + v + ';background:var(' + TIP[i].v + ')"></i>' : ''; }).join('') + '</div>'; };
  return '<section class="card"><div class="sec-h"><div><h2>Dónde salen ofertas</h2><p class="hint">Número de ofertas por población. Pulsa una población para ver sus ofertas; la estrella la guarda como zona tuya.</p></div></div>' +
    '<div class="field" style="margin-top:12px"><label>Periodo</label><div class="row" role="group" aria-label="Periodo">' + [[4, 'Últimas 4 semanas'], [8, 'Últimas 8'], [16, 'Últimas 16'], [99, 'Todo']].map(function (x) { return '<button class="chip" type="button" data-z="win" data-v="' + x[0] + '" aria-pressed="' + (Z.win === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="field" style="margin-top:12px"><label>Cuerpo</label><div class="row" role="group" aria-label="Cuerpo">' + [['all', 'Todos']].concat(CUCHIPS).map(function (x) { return '<button class="chip" type="button" data-z="cu" data-v="' + x[0] + '" aria-pressed="' + (String(Z.cu) === String(x[0])) + '">' + x[1] + '</button>'; }).join('') + '</div></div></section>' +
    '<section class="grid2"><div class="card"><h3>Por provincia</h3><div style="margin-top:8px">' + provT.map(function (p) { return '<div class="zrow"><div class="zname"><b>' + p.p + '</b></div>' + '<div class="zbar" style="width:' + Math.max(6, 100 * p.tot / pm) + '%">' + p.t.map(function (v, i) { return v ? '<i style="flex:' + v + ';background:var(' + TIP[i].v + ')"></i>' : ''; }).join('') + '</div><div class="zn num">' + p.tot + '</div></div>'; }).join('') + '</div>' + legend(TIP.map(function (t) { return { n: t.n, c: t.v }; })) + '</div>' +
    '<div class="card"><h3>Ritmo medio</h3><p class="hint" style="margin-top:4px">Ofertas por semana en ' + (Z.win >= 99 ? 'todo el periodo' : 'el periodo elegido') + '</p><div class="kpis"><div class="kpi"><b class="num">' + (rows.reduce(function (s, r) { return s + r.tot; }, 0) / totW).toFixed(0) + '</b><span>ofertas/semana</span></div><div class="kpi"><b class="num">' + rows.length + '</b><span>poblaciones</span></div><div class="kpi"><b class="num">' + rows.reduce(function (s, r) { return s + r.tot; }, 0) + '</b><span>ofertas en total</span></div></div></div></section>' +
    '<section class="card"><h3>Poblaciones</h3><div style="margin-top:6px">' + shown.map(function (r) {
      return '<div class="zrow"><div class="zname">' + starBtn(r.n) + '<button class="lnk" type="button" data-pob="' + esc(r.n) + '">' + esc(r.n) + '</button></div><div class="zbar" style="width:' + Math.max(6, 100 * r.tot / mx) + '%">' + r.t.map(function (v, i) { return v ? '<i style="flex:' + v + ';background:var(' + TIP[i].v + ')" title="' + TIP[i].n + ': ' + v + '"></i>' : ''; }).join('') + '</div><div class="zn num">' + r.tot + '</div></div>';
    }).join('') + '</div>' + (rows.length > 20 ? '<div class="row" style="justify-content:center;margin-top:12px"><button class="btn small" id="zall">' + (Z.all ? 'Ver solo las 20 primeras' : 'Ver las ' + rows.length) + '</button></div>' : '') + '</section>';
}
function afterZonas() {
  var v = $('#view');
  $$('button[data-z]', v).forEach(function (b) { b.addEventListener('click', function () { Z[b.dataset.z] = b.dataset.z === 'win' ? +b.dataset.v : b.dataset.v; render(); }); });
  $$('button[data-pob]', v).forEach(function (b) { b.addEventListener('click', function () { F = { conv: 'all', cu: 'all', prov: 'all', tipo: 'all', q: '', mine: false, pob: b.dataset.pob, shown: 24 }; location.hash = '#ofertas'; }); });
  var za = $('#zall'); if (za) za.addEventListener('click', function () { Z.all = !Z.all; render(); });
  bindFavs(v, function () { render(); });
}

/* ---- Mi posición ---- */
function groupsFor(cu) {
  var s = {}; D.cortes.forEach(function (r) { if (r[1] === cu) s[r[2]] = 1; });
  return Object.keys(s).map(Number).sort();
}
var CUKEYS = [['AJ', 'Auxilio Judicial'], ['TPA', 'Tramitación Procesal y Administrativa'], ['GPA', 'Gestión Procesal y Administrativa'], ['MF', 'Médicos Forenses']];
function viewPos() {
  if (typeof P.cu !== 'string') P.cu = 'AJ';
  var gs = groupsFor(P.cu); if (gs.indexOf(+P.g) < 0) P.g = gs[0];
  return '<section class="card"><h2>Mi posición</h2><p class="hint">Compara tu posición con hasta dónde han llegado las adjudicaciones de tu grupo cada semana.</p>' +
    '<div class="grid2" style="gap:12px;margin-top:14px"><div class="field"><label for="p-cu">Cuerpo</label><select class="input" id="p-cu">' + CUKEYS.map(function (k) { return '<option value="' + k[0] + '"' + (P.cu === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="p-g">Mi grupo</label><select class="input" id="p-g">' + gs.map(function (g) { return '<option value="' + g + '"' + (+P.g === g ? ' selected' : '') + '>Grupo ' + g + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="p-pos">Mi posición dentro del grupo</label><input class="input" id="p-pos" type="number" inputmode="numeric" min="1" step="1" value="' + esc(P.pos) + '"></div>' +
    '<div class="field"><label>Periodo</label><div class="row" role="group" aria-label="Periodo">' + [['todas', 'Desde la 18'], ['22', 'Desde la 22']].map(function (x) { return '<button class="chip" type="button" data-per="' + x[0] + '" aria-pressed="' + (P.per === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div></div></section>' +
    '<section id="pos-out" class="grid2" style="align-items:start"></section>' +
    '<section class="callout"><b>¿Cómo sé mi posición?</b> El listado oficial no numera las filas. Dentro de tu cuerpo, las personas van en bloques por grupo (1, 2, 3 y 4). Tu posición es el lugar que ocupas contando solo desde el principio de tu grupo. Es la parte más manual de la consulta. Con el área personal no hace falta contar: la web encuentra tu fila. <a href="#cuenta">Ver cómo será</a>.</section>';
}
function cutChart(host, rows, pos) {
  function draw() {
    if (!host || !host.isConnected) return;
    var Wd = Math.max(260, host.clientWidth), H = 230, m = { l: 40, r: 8, t: 10, b: 26 }, iw = Wd - m.l - m.r, ih = H - m.t - m.b;
    var top = Math.max(pos, 10, Math.max.apply(null, rows.map(function (r) { return r[6] == null ? 0 : r[6]; }))), nm = nice(top), n = rows.length, st = iw / n;
    var y = function (v) { return m.t + ih - (v / nm.m) * ih; };
    var s = '<svg viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="Última posición adjudicada por semana en tu grupo, comparada con tu posición">';
    for (var v = 0; v <= nm.m; v += nm.t) s += '<line x1="' + m.l + '" x2="' + (Wd - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    s += '<line x1="' + m.l + '" x2="' + (Wd - m.r) + '" y1="' + y(Math.min(pos, nm.m)) + '" y2="' + y(Math.min(pos, nm.m)) + '" stroke="var(--c-sus)" stroke-width="2" stroke-dasharray="5 4"/>';
    rows.forEach(function (r, i) {
      var x = m.l + st * i + st / 2, lb = ((n - 1 - i) % Math.ceil(n / 8) === 0) ? r[0] : '';
      if (lb !== '') s += '<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + lb + '</text>';
      if (r[6] != null) s += '<circle cx="' + x.toFixed(1) + '" cy="' + y(r[6]).toFixed(1) + '" r="5" style="fill:' + (r[6] >= pos ? 'var(--brand)' : 'var(--c-none)') + '" stroke="var(--surface)" stroke-width="2"/>';
      else s += '<line x1="' + (x - 4) + '" x2="' + (x + 4) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--c-none)" stroke-width="3" stroke-linecap="round"/>';
      s += '<rect class="hit" data-i="' + i + '" x="' + (m.l + st * i).toFixed(1) + '" y="' + m.t + '" width="' + st.toFixed(1) + '" height="' + ih + '" fill="transparent"/>';
    });
    host.innerHTML = s + '</svg>';
    $$('.hit', host).forEach(function (el) {
      var i = +el.dataset.i, r = rows[i], go = function (e) { showTip('<b>Conv. ' + r[0] + '/2026</b>' + tipRows([['Última posición', r[6] == null ? '—' : r[6]], ['Piden ofertas', r[4]], ['Adjudicadas', r[5]]]), e.clientX, e.clientY); };
      el.addEventListener('pointermove', go); el.addEventListener('pointerdown', go); el.addEventListener('pointerleave', hideTip);
    });
  }
  draw(); redraws.push(draw);
}
function renderPos() {
  var out = $('#pos-out'); if (!out) return;
  var pos = Math.max(1, Math.floor(+P.pos) || 1), minC = P.per === '22' ? 22 : 18;
  var rows = D.cortes.filter(function (r) { return r[1] === P.cu && r[2] === +P.g && r[0] >= minC; }).sort(function (a, b) { return a[0] - b[0]; });
  if (!rows.length) { out.innerHTML = '<div class="card empty">No hay datos de este cuerpo y grupo.</div>'; return; }
  var lastR = rows[rows.length - 1], size = lastR[3];
  var W = rows.length, withAdj = rows.filter(function (r) { return r[6] != null; }), K = withAdj.filter(function (r) { return r[6] >= pos; }).length;
  var cuts = withAdj.map(function (r) { return r[6]; }).sort(function (a, b) { return a - b; });
  var med = cuts.length ? cuts[Math.floor(cuts.length / 2)] : null;
  var share = W ? K / W : 0;
  var label = K === 0 ? 'Aún no se ha alcanzado' : share >= 0.7 ? 'Se alcanzó casi siempre' : share >= 0.3 ? 'Se alcanzó a veces' : 'Se alcanzó pocas veces';
  var cls = share >= 0.7 ? 'ok' : share >= 0.3 ? '' : 'warn';
  var lastTxt = lastR[6] != null ? 'La última semana (' + lastR[0] + '/2026), la última persona adjudicada de tu grupo estaba en la posición <b class="num">' + lastR[6] + '</b>.' : 'La última semana (' + lastR[0] + '/2026) no hubo adjudicaciones en tu grupo.';
  var over = pos > size ? '<p class="hint" style="color:var(--warn)">Tu posición supera el tamaño actual del grupo (' + size + ' personas).</p>' : '';
  out.innerHTML = '<div class="card"><span class="pill ' + cls + '">' + label + '</span>' +
    '<p class="verdict" style="margin-top:10px">En <em class="num">' + K + ' de ' + W + ' semanas</em> hubo adjudicaciones en tu grupo en tu posición o más abajo.</p>' +
    '<p style="margin-top:8px">' + lastTxt + (med != null ? ' Mediana de las semanas con adjudicación: <b class="num">' + med + '</b>.' : '') + '</p>' + over +
    '<div class="kpis"><div class="kpi"><b class="num">' + size + '</b><span>personas en el grupo</span></div><div class="kpi"><b class="num">' + lastR[4] + '</b><span>piden ofertas esta semana</span></div><div class="kpi"><b class="num">' + lastR[5] + '</b><span>adjudicadas esta semana</span></div></div>' +
    '<p class="hint" style="margin-top:12px">Orientativo. Adjudicar a alguien por debajo de ti no significa que a ti te hubiera tocado: depende de qué ofertas pidió cada persona y de las zonas. Una semana sin adjudicaciones en tu grupo cuenta como semana sin alcanzar tu posición.</p></div>' +
    '<div class="card"><h3>Última posición adjudicada cada semana</h3><p class="hint">Dentro de tu grupo. La línea discontinua es tu posición. Los valores iniciales (grupo 3, posición 300) son un ejemplo: cámbialos arriba.</p><div class="chart" id="cutchart" style="margin-top:8px"></div>' +
    '<div class="legend" style="margin-top:6px"><span><i class="sw" style="background:var(--brand);border-radius:50%"></i>Tu posición o más abajo</span><span><i class="sw" style="background:var(--c-none);border-radius:50%"></i>Por encima de ti</span><span><i class="sw" style="background:transparent;border:1.5px dashed var(--c-sus);height:0;width:16px;border-radius:0"></i>Tu posición</span></div>' +
    tableToggle('tbl-cut', ['Convocatoria', 'Personas', 'Piden ofertas', 'Adjudicadas', 'Última posición'], rows.map(function (r) { return [r[0] + '/2026', r[3], r[4], r[5], r[6] == null ? '—' : r[6]]; })) + '</div>';
  bindTables(out);
  cutChart($('#cutchart'), rows, pos);
}
function afterPos() {
  var v = $('#view');
  $('#p-cu').addEventListener('change', function (e) { P.cu = e.target.value; store.set('pos', P); render(); });
  $('#p-g').addEventListener('change', function (e) { P.g = +e.target.value; store.set('pos', P); redraws.length = 0; renderPos(); });
  $('#p-pos').addEventListener('input', function (e) { P.pos = e.target.value; store.set('pos', P); redraws.length = 0; renderPos(); });
  $$('button[data-per]', v).forEach(function (b) { b.addEventListener('click', function () { P.per = b.dataset.per; store.set('pos', P); render(); }); });
  renderPos();
}


/* ---- Cuenta (vista previa) ---- */
var C = store.get('acc', { home: 'València', rad: 30, per: 8 });
function dpob(p) { return p.replace('Castelló de la Plana/Castellón de la Plana', 'Castelló de la Plana'); }
function rad(x) { return x * Math.PI / 180; }
function km(a, b) {
  var dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function homeIdx() { for (var i = 0; i < D.pobs.length; i++) if (dpob(D.pobs[i]) === C.home) return i; return 14; }
function accData(S) {
  var pos = Math.max(1, Math.floor(+S.pos) || 1), g = +S.g;
  var cs = D.cortes.filter(function (r) { return r[1] === S.cu; });
  var lastC = Math.max.apply(null, cs.map(function (r) { return r[0]; }));
  var lw = cs.filter(function (r) { return r[0] === lastC; }).sort(function (a, b) { return a[2] - b[2]; });
  var off = 0, tot = 0, partAhead = 0;
  lw.forEach(function (r) { tot += r[3]; if (r[2] < g) { off += r[3]; partAhead += r[4]; } });
  return { pos: pos, g: g, lastC: lastC, lw: lw, off: off, tot: tot, partAhead: partAhead, mine: lw.filter(function (r) { return r[2] === g; })[0] };
}
function viewCuenta() {
  if (ACC) return '<section id="acc-root" aria-live="polite"><div class="card empty">Cargando tu cuenta…</div></section>';
  if (typeof P.cu !== 'string') P.cu = 'AJ';
  var gs = groupsFor(P.cu); if (gs.indexOf(+P.g) < 0) P.g = gs[0];
  var homes = D.pobs.map(function (p, i) { return { i: i, n: dpob(p) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
  return '<section class="hero"><div class="hero-t"><p class="eyebrow">Área personal · vista previa</p>' +
    '<h1>Tu puesto, quién tienes delante y dónde hay plazas cerca</h1>' +
    '<p class="lead">Escribes tu nombre una vez y la web encuentra tu fila en el listado oficial. Tú confirmas que eres tú, y nadie más ve tu nombre.</p>' +
    '<div class="row"><button class="btn primary" type="button" disabled>Crear cuenta · próximamente</button><button class="btn" id="goDemo" type="button">Ver cómo será</button></div></div>' +
    pricing() + '</section>' +
    '<section class="card"><h2>Cómo se empieza</h2><div class="steps3" style="margin-top:12px"><div><b>1. Escribes tu nombre y eliges tu población</b>El nombre, como aparece en el listado oficial.</div><div><b>2. Confirmas tu fila</b>La web te muestra tu cuerpo, grupo y puesto, y confirmas que eres tú.</div><div><b>3. Lo usas gratis</b>Todo el área personal sin pagar hasta el 31 de diciembre de 2026.</div></div></section>' +
    '<section class="card" id="demo"><div class="sec-h"><div><h2>Así se verá tu cuenta</h2><p class="hint">Persona ficticia. Cambia cuerpo, grupo y puesto para probarlo: las cifras salen de los listados reales de la última semana.</p></div><span class="pill warn">Datos de ejemplo</span></div>' +
    '<div class="grid2" style="gap:12px;margin-top:14px"><div class="field"><label for="c-cu">Cuerpo</label><select class="input" id="c-cu">' + CUKEYS.map(function (k) { return '<option value="' + k[0] + '"' + (P.cu === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="c-g">Grupo</label><select class="input" id="c-g">' + gs.map(function (g) { return '<option value="' + g + '"' + (+P.g === g ? ' selected' : '') + '>Grupo ' + g + '</option>'; }).join('') + '</select></div>' +
    '<div class="field"><label for="c-pos">Puesto dentro del grupo</label><input class="input" id="c-pos" type="number" inputmode="numeric" min="1" step="1" value="' + esc(P.pos) + '"></div>' +
    '<div class="field"><label for="c-home">Mi población</label><select class="input" id="c-home">' + homes.map(function (h) { return '<option value="' + esc(h.n) + '"' + (h.n === C.home ? ' selected' : '') + '>' + esc(h.n) + '</option>'; }).join('') + '</select></div></div></section>' +
    '<section id="acc-out" style="display:grid;gap:22px"></section>' +
    '<section class="card"><div class="sec-h"><h3>Avisos</h3><span class="pill">Con tu cuenta</span></div><p class="hint">Avisos en tu móvil o navegador, para no tener que entrar cada semana. Se activan desde tu cuenta.</p>' +
    '<label class="alrt"><input type="checkbox" checked disabled> Ofertas nuevas en mis poblaciones y mi cuerpo, cuando se publica el listado del viernes.</label>' +
    '<label class="alrt"><input type="checkbox" checked disabled> Aviso cuando el último corte se acerque a mi puesto.</label>' +
    '<label class="alrt"><input type="checkbox" disabled> Resumen del martes con las adjudicaciones de mi grupo.</label></section>' +
    '<section class="callout"><b>Tu nombre.</b> Se usa solo para encontrar tu fila en el listado oficial. No se publica ni lo ve nadie más, y podrás borrar tu cuenta y tus datos cuando quieras. Por delante de ti se muestran cifras, nunca nombres de otras personas.</section>';
}
var curAcc = null;
function rerenderAcc() { if (!curAcc) return; renderCuenta(curAcc.out, curAcc.S); }
function renderCuenta(out, S) {
  if (!out) return;
  curAcc = { out: out, S: S };
  var d = accData(S), pos = d.pos, mine = d.mine;
  if (!mine) { out.innerHTML = '<div class="card empty">No hay datos de este cuerpo y grupo.</div>'; return; }
  var ahead = d.off + pos - 1, maxN = Math.max.apply(null, d.lw.map(function (r) { return r[3]; }));
  var rowsAll = D.cortes.filter(function (r) { return r[1] === S.cu && r[2] === d.g && r[0] >= 18; }).sort(function (a, b) { return a[0] - b[0]; });
  var rowsC = C.per === 8 ? rowsAll.slice(-8) : rowsAll;
  var withCut = rowsAll.filter(function (r) { return r[6] != null; });
  var lastCut = withCut.length ? withCut[withCut.length - 1] : null;
  var recent = rowsAll.slice(-8).filter(function (r) { return r[6] != null; }).map(function (r) { return r[6]; }).sort(function (a, b) { return a - b; });
  var med8 = recent.length ? recent[Math.floor(recent.length / 2)] : null;
  var cutTxt = lastCut ? (lastCut[6] >= pos ? 'En la última semana con adjudicaciones en tu grupo (conv. ' + lastCut[0] + '), el corte llegó a tu puesto o más allá.' : 'En la última semana con adjudicaciones en tu grupo (conv. ' + lastCut[0] + '), el corte estaba en el puesto <b class="num">' + lastCut[6] + '</b>: te faltaban <b class="num">' + (pos - lastCut[6]) + '</b> puestos.') : 'Tu grupo no tiene adjudicaciones en las semanas con datos.';
  var grp = d.lw.map(function (r) {
    var own = r[2] === d.g, tag = own ? 'tu grupo' : r[2] < d.g ? 'por delante' : 'por detrás';
    var col = own ? 'var(--brand)' : r[2] < d.g ? 'var(--c-vac)' : 'var(--c-none)';
    return '<div class="grow"><div class="gh"><b>Grupo ' + r[2] + ' <span class="pill' + (own ? ' ok' : '') + '">' + tag + '</span></b><span class="muted num">' + r[3].toLocaleString('es-ES') + ' personas</span></div>' +
      '<div class="gbar" aria-hidden="true"><i style="width:' + Math.max(1, 100 * r[3] / maxN) + '%;background:' + col + '"></i>' + (own ? '<u style="left:calc(' + (100 * Math.min(pos, r[3]) / maxN) + '% - 1px)" title="Tu puesto"></u>' : '') + '</div>' +
      '<p class="hint">Esta semana: ' + r[4] + ' piden ofertas, ' + r[5] + ' adjudicadas' + (r[6] != null ? ', último puesto adjudicado ' + r[6] : '') + '.</p></div>';
  }).join('');
  var hi = homeIdx(), home = D.xy[hi], from = last.c - 7, near = {}, lastNear = [];
  allOffers.forEach(function (o) {
    if (CUC[o.cu] !== S.cu) return;
    var dist = km(home, D.xy[o.pi]); if (dist > C.rad) return;
    if (o.c >= from && o.c <= last.c) { var z = near[o.pi] || (near[o.pi] = { n: o.pob, d: dist, t: [0, 0, 0], tot: 0 }); z.t[o.tipo]++; z.tot++; }
    if (o.c === TOPC) lastNear.push({ o: o, d: dist });
  });
  var nearRows = Object.keys(near).map(function (k) { return near[k]; }).sort(function (a, b) { return a.d - b.d; }), maxT = Math.max.apply(null, nearRows.map(function (z) { return z.tot; }).concat([1]));
  lastNear.sort(function (a, b) { return a.d - b.d; });
  var kmTxt = function (x) { return x < 1 ? 'en tu población' : '≈ ' + Math.round(x) + ' km'; };
  var cuName = CUKEYS.filter(function (k) { return k[0] === S.cu; })[0][1];
  out.innerHTML =
    '<div class="card"><div class="week-h"><h2>Tu ficha</h2><span class="muted num">Listado de la conv. ' + d.lastC + '/2026</span></div><p class="hint">' + cuName + ' · grupo ' + d.g + ' · puesto ' + pos + '</p>' +
    '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(135px,1fr))"><div class="kpi"><b class="num">' + pos + '</b><span>puesto en tu grupo, de ' + mine[3].toLocaleString('es-ES') + '</span></div>' +
    '<div class="kpi"><b class="num">' + (d.off + pos).toLocaleString('es-ES') + '</b><span>puesto en el cuerpo, de ' + d.tot.toLocaleString('es-ES') + '</span></div>' +
    '<div class="kpi"><b class="num">' + ahead.toLocaleString('es-ES') + '</b><span>personas por delante</span></div>' +
    '<div class="kpi"><b class="num">' + d.partAhead + '</b><span>de grupos anteriores piden ofertas esta semana</span></div></div>' +
    (pos > mine[3] ? '<p class="hint" style="color:var(--warn);margin-top:10px">Tu puesto supera el tamaño actual del grupo (' + mine[3] + ' personas).</p>' : '') + '</div>' +
    '<div class="grid2" style="align-items:start"><div class="card"><h3>Quién tienes delante</h3><p class="hint">Cifras por grupo, sin nombres. El orden del listado es grupo 1, 2, 3 y 4. La marca naranja es tu puesto. En cada grupo solo piden ofertas algunas personas cada semana, y muchas solo piden las cercanas a donde viven.</p><div style="margin-top:8px">' + grp + '</div></div>' +
    '<div class="card"><h3>Tu puesto frente al corte</h3><p class="hint">Última posición adjudicada de tu grupo cada semana. La línea discontinua es tu puesto.</p>' +
    '<div class="row" role="group" aria-label="Periodo" style="margin-top:10px">' + [[8, 'Últimas 8 semanas'], [0, 'Desde la 18']].map(function (x) { return '<button class="chip" type="button" data-cper="' + x[0] + '" aria-pressed="' + (C.per === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<div class="chart" id="accchart" style="margin-top:8px"></div>' +
    '<div class="legend" style="margin-top:6px"><span><i class="sw" style="background:var(--brand);border-radius:50%"></i>Tu puesto o más abajo</span><span><i class="sw" style="background:var(--c-none);border-radius:50%"></i>Por encima de ti</span></div>' +
    '<p style="margin-top:12px">' + cutTxt + (med8 != null ? ' Mediana de las últimas semanas con adjudicación: <b class="num">' + med8 + '</b>.' : '') + '</p><p class="hint" style="margin-top:6px">Es lo que ha pasado, no una predicción: el corte depende de las ofertas que salgan y de lo que pida cada persona.</p></div></div>' +
    '<div class="card"><div class="sec-h"><div><h3>Cerca de ti</h3><p class="hint">Ofertas de ' + cuName + ' desde ' + esc(C.home) + '. Distancia aproximada en línea recta. Muchas personas solo piden ofertas cerca de donde viven, por eso cuentan las de tu zona.</p></div></div>' +
    '<div class="row" role="group" aria-label="Distancia máxima" style="margin-top:10px">' + [[15, '15 km'], [30, '30 km'], [60, '60 km'], [100, '100 km'], [999, 'Toda la Comunitat']].map(function (x) { return '<button class="chip" type="button" data-crad="' + x[0] + '" aria-pressed="' + (C.rad === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<div class="grid2" style="align-items:start;margin-top:14px"><div><h3 style="font-size:15px">Poblaciones, últimas 8 semanas</h3>' +
    (nearRows.length ? '<div style="margin-top:6px">' + nearRows.slice(0, 12).map(function (z) {
      return '<div class="zrow"><div class="zname" style="flex-direction:column;align-items:flex-start;gap:0"><b>' + esc(z.n) + '</b><span class="muted" style="font-size:13px">' + kmTxt(z.d) + '</span></div><div class="zbar" style="width:' + Math.max(6, 100 * z.tot / maxT) + '%">' + z.t.map(function (v, i) { return v ? '<i style="flex:' + v + ';background:var(' + TIP[i].v + ')" title="' + TIP[i].n + ': ' + v + '"></i>' : ''; }).join('') + '</div><div class="zn num">' + z.tot + '</div></div>';
    }).join('') + '</div>' : '<p class="hint" style="margin-top:8px">No ha habido ofertas de tu cuerpo a esta distancia en las últimas 8 semanas.</p>') + '</div>' +
    '<div><h3 style="font-size:15px">Ofertas de esta semana (conv. ' + TOPC + (provW ? ', provisional' : '') + ')</h3>' +
    (lastNear.length ? '<div class="offers" style="margin-top:8px;grid-template-columns:1fr">' + lastNear.slice(0, 5).map(function (x) { return offerCard(x.o, kmTxt(x.d)); }).join('') + '</div>' + (lastNear.length > 5 ? '<p class="hint" style="margin-top:8px">Y ' + (lastNear.length - 5) + ' más en <a href="#ofertas">Ofertas</a>.</p>' : '') : '<p class="hint" style="margin-top:8px">Esta semana no hay ofertas de tu cuerpo a esta distancia.</p>') + '</div></div></div>';
  cutChart($('#accchart'), rowsC, pos);
  bindCuenta(out);
}
function afterCuenta() {
  if (ACC) { accBoot(); return; }
  var v = $('#view');
  $('#goDemo').addEventListener('click', function () { var el = $('#demo'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#c-cu').addEventListener('change', function (e) { P.cu = e.target.value; store.set('pos', P); render(); });
  $('#c-g').addEventListener('change', function (e) { P.g = +e.target.value; store.set('pos', P); rerenderAcc(); });
  $('#c-pos').addEventListener('input', function (e) { P.pos = e.target.value; store.set('pos', P); rerenderAcc(); });
  $('#c-home').addEventListener('change', function (e) { C.home = e.target.value; store.set('acc', C); rerenderAcc(); });
  renderCuenta($('#acc-out'), P);
}
function bindCuenta(v) {
  $$('button[data-cper]', v).forEach(function (b) { b.addEventListener('click', function () { C.per = +b.dataset.cper; store.set('acc', C); rerenderAcc(); }); });
  $$('button[data-crad]', v).forEach(function (b) { b.addEventListener('click', function () { C.rad = +b.dataset.crad; store.set('acc', C); onProfile(); rerenderAcc(); }); });
}
var onProfile = function () {};

/* ---- Cuenta real (con Supabase) ---- */
var A = { mode: 'in', me: null, pos: null, hist: null, sel: 0, nombre: '', view: 'main', admin: null };
var ESTADO = { no_pide: 'No pides ofertas esta semana', pide_sin_plaza: 'Has pedido ofertas esta semana y no te ha tocado ninguna', adjudicada: 'Te han adjudicado una oferta esta semana', adjudicada_otro_cuerpo: 'Tenías ya una adjudicación en otro cuerpo' };
function cuNombre(c) { var k = CUKEYS.filter(function (x) { return x[0] === c; })[0]; return k ? k[1] : c; }
function accRoot() {
  var r = $('#acc-root');
  if (r && !r.__aj) { r.__aj = 1; r.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-goaj]') : null; if (t) { e.preventDefault(); A.view = 'ajustes'; accLoad(); return; }
    var g = e.target.closest ? e.target.closest('[data-goinv]') : null; if (g) { e.preventDefault(); irInv(); }
  }); }
  return r;
}
function msg(f) { return f ? '<div class="msg ' + (f.err ? 'err' : 'ok') + '" role="' + (f.err ? 'alert' : 'status') + '">' + esc(f.err || f.ok) + '</div>' : ''; }
function pidOfName(n) { if (!D.pid) return null; for (var i = 0; i < D.pobs.length; i++) if (dpob(D.pobs[i]) === n) return D.pid[i]; return null; }
function pushFav(name, on) { if (ACC && ACC.loggedIn() && A.me) { var id = pidOfName(name); if (id != null) ACC.setZona(id, on)['catch'](function () {}); } }
var saveProfileSoon = debounce(function () {
  if (!ACC || !ACC.loggedIn() || !A.me) return;
  var id = pidOfName(C.home); if (id == null) return;
  ACC.saveProfile({ poblacion_base_id: id, radio_km: C.rad })['catch'](function () {});
}, 600);
onProfile = saveProfileSoon;

function pricing() {
  return '<div class="card"><p class="eyebrow">Precio</p><div class="price-n" style="margin-top:6px"><b>Gratis</b> hasta fin de 2026</div>' +
    '<p style="margin-top:8px">Todo el área personal sin pagar hasta el <b>31 de diciembre de 2026</b>. Desde 2027, <b class="num">9,99 €</b> por todo el año 2027, sin renovación automática.</p>' +
    '<p style="margin-top:8px"><b>Invita a 3 compañeros:</b> si pagan su año, el tuyo te sale gratis.</p>' +
    '<p class="hint" style="margin-top:8px">Ver ofertas, zonas, mapa y datos sigue siendo gratis.</p></div>';
}
function accFatal(e) {
  var r = accRoot(); if (!r) return;
  if (e && (e.status === 401 || e.status === 403)) { ACC.signOut(); A.me = null; return accAuth({ err: 'Tu sesión ha caducado. Vuelve a entrar.' }); }
  r.innerHTML = '<div class="card empty" role="alert"><b>No se ha podido cargar tu cuenta.</b><br>' + esc(e && e.message || 'Error desconocido') + '<br><button class="btn" id="a-retry" type="button" style="margin-top:12px">Reintentar</button></div>';
  $('#a-retry').addEventListener('click', accLoad);
}
function accBoot() {
  ACC.whenReady().then(function () {
    var h = ACC.consumeHash(), flash = null;
    if (h.error) flash = { err: h.error };
    else if (h.confirmed) flash = { ok: 'Correo confirmado. Ya puedes seguir.' };
    if (h.recovery && ACC.loggedIn()) return accRecovery();
    if (!ACC.loggedIn()) {
      if (INV_NUEVO) { INV_NUEVO = false; A.mode = 'up'; }
      if (!flash && store.get('inv', '')) flash = { ok: 'Te ha invitado un compañero: ' + (new Date() < GRATIS_FIN ? 'es gratis todo 2026. Crea tu cuenta (o entra en la tuya) para empezar.' : 'al crear tu cuenta (o entrar en la tuya) tendrás 7 días más de prueba.') };
      return accAuth(flash);
    }
    accLoad(flash);
  });
}
function submitForm(form, fn) {
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var btn = $('button[type=submit]', form); if (btn.disabled) return;
    btn.disabled = true; var t = btn.textContent; btn.textContent = 'Un momento…';
    var done = function () { if (btn.isConnected) { btn.disabled = false; btn.textContent = t; } };
    Promise.resolve().then(function () { return fn(); }).then(done, function (e) { done(); var m = $('#f-msg', form); if (m) m.innerHTML = msg({ err: e && e.message || 'Error' }); });
  });
}
function accAuth(flash) {
  var r = accRoot(); if (!r) return;
  var up = A.mode === 'up', forgot = A.mode === 'forgot';
  var form = '<div class="row" role="group" aria-label="Entrar o crear cuenta">' +
    [['in', 'Entrar'], ['up', 'Crear cuenta']].map(function (x) { return '<button class="chip" type="button" data-amode="' + x[0] + '" aria-pressed="' + (A.mode === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<form class="form" id="auth-f" novalidate style="margin-top:14px">' +
    '<div class="field"><label for="a-email">Correo electrónico</label><input class="input" id="a-email" type="email" autocomplete="email" inputmode="email" required></div>' +
    (forgot ? '' : '<div class="field"><label for="a-pw">Contraseña' + (up ? ' (mínimo 8 caracteres)' : '') + '</label><input class="input" id="a-pw" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" required></div>') +
    '<div id="f-msg">' + msg(flash) + '</div>' +
    '<button class="btn primary" type="submit">' + (forgot ? 'Enviarme un enlace' : up ? 'Crear cuenta' : 'Entrar') + '</button>' +
    (A.mode === 'in' ? '<button class="linkbtn" type="button" id="a-forgot">He olvidado la contraseña</button>' : forgot ? '<button class="linkbtn" type="button" id="a-back">Volver</button>' : '') +
    '</form>';
  r.innerHTML = '<section class="hero"><div class="hero-t"><p class="eyebrow">Área personal</p><h1>' + (forgot ? 'Recupera tu contraseña' : 'Tu puesto, quién tienes delante y dónde hay plazas cerca') + '</h1>' +
    '<p class="lead">Crea tu cuenta, escribe tu nombre una vez y la web encuentra tu fila en el listado oficial. Tú confirmas que eres tú, y nadie más ve tu nombre.</p></div><div class="card">' + form + '</div></section>' +
    pricing() +
    '<section class="card"><h2>Cómo se empieza</h2><div class="steps3" style="margin-top:12px"><div><b>1. Creas tu cuenta</b>Con tu correo y una contraseña.</div><div><b>2. Confirmas tu fila</b>Escribes tu nombre y la web te muestra tu cuerpo, grupo y puesto.</div><div><b>3. Lo usas gratis</b>Todo el área personal sin pagar hasta el 31 de diciembre de 2026.</div></div></section>' +
    '<section class="callout"><b>Tu nombre.</b> Se usa solo para encontrar tu fila en el listado oficial. Se guarda en tu cuenta, y solo lo ves tú. Los listados de la web no guardan nombres: solo un código que no se puede deshacer y que sirve para reconocer tu fila. Por delante de ti se muestran cifras, nunca nombres de otras personas. Puedes borrar tu cuenta y tus datos cuando quieras.</section>';
  $$('button[data-amode]', r).forEach(function (b) { b.addEventListener('click', function () { A.mode = b.dataset.amode; accAuth(); }); });
  var fg = $('#a-forgot'); if (fg) fg.addEventListener('click', function () { A.mode = 'forgot'; accAuth(); });
  var bk = $('#a-back'); if (bk) bk.addEventListener('click', function () { A.mode = 'in'; accAuth(); });
  submitForm($('#auth-f'), function () {
    var email = $('#a-email').value.trim(), pw = $('#a-pw') ? $('#a-pw').value : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Escribe un correo válido.');
    if (forgot) return ACC.recover(email).then(function () { $('#f-msg').innerHTML = msg({ ok: 'Si hay una cuenta con ese correo, te llegará un enlace para elegir una contraseña nueva.' }); });
    if (!pw) throw new Error('Escribe la contraseña.');
    if (up) {
      if (pw.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      return ACC.signUp(email, pw).then(function (res) {
        if (res.confirmed) return accLoad({ ok: 'Cuenta creada.' });
        $('#auth-f').innerHTML = msg({ ok: 'Te hemos enviado un correo a ' + email + '. Pulsa el enlace para confirmar la cuenta y vuelve aquí. Si no llega, mira en spam.' });
      });
    }
    return ACC.signIn(email, pw).then(function () { accLoad(); });
  });
}
function accRecovery() {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<section class="card"><h2>Elige una contraseña nueva</h2><form class="form" id="rec-f" novalidate style="margin-top:12px"><div class="field"><label for="r-pw">Contraseña nueva (mínimo 8 caracteres)</label><input class="input" id="r-pw" type="password" autocomplete="new-password" required></div><div id="f-msg"></div><button class="btn primary" type="submit">Guardar contraseña</button></form></section>';
  submitForm($('#rec-f'), function () {
    var pw = $('#r-pw').value; if (pw.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    return ACC.setPassword(pw).then(function () { accLoad({ ok: 'Contraseña cambiada.' }); });
  });
}
function accLoad(flash) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<div class="card empty" role="status">Cargando tu cuenta…</div>';
  syncAcct();
  Promise.all([ACC.me(), ACC.esAdmin()['catch'](function () { return false; })]).then(function (res) {
    var me = res[0]; A.me = me; A.admin = !!res[1]; applyMe(me);
    var ln = nombreLocal();
    if (ln && me.listas.length && !(me.perfil && me.perfil.nombre)) ACC.guardarNombre(ln).then(function () { if (!A.me.perfil) A.me.perfil = {}; A.me.perfil.nombre = ln; }, function () {});
    if (!ORIGEN_HECHO && ACC.marcarOrigen) { ORIGEN_HECHO = true; ACC.marcarOrigen(origen(), store.get('o', '') || null)['catch'](function () {}); }
    var inv = store.get('inv', '');
    if (inv && me.listas.length && A.view !== 'test' && ACC.usarInvitacion) {
      store.set('inv', '');
      return ACC.usarInvitacion(inv).then(function () { accLoad({ ok: 'Invitación aplicada: tienes 7 días más de prueba.' + (flash && flash.ok ? ' ' + flash.ok : '') }); },
        function (e) { var m = (e && e.message) || ''; accLoad(/propio/i.test(m) ? flash : { err: 'No se ha podido aplicar la invitación: ' + m }); });
    }
    if (PAGO) { A.view = 'main'; flash = pagoFlash() || flash; }
    if (A.view === 'ajustes') return accAjustes(flash);
    if (A.view === 'test' && A.admin) return accAlta(flash, { test: true });
    if (A.view === 'usuarios' && A.admin) return accUsuarios(flash);
    if (A.view === 'buzon' && A.admin) return accBuzon(flash);
    if (A.view === 'sugerencias') return accSug(flash);
    if (A.view === 'testers' && A.admin) return accTesters(flash);
    if (A.view === 'ruta' && RUTA.o) return accRuta(flash);
    A.view = 'main';
    if (!me.listas.length) return accAlta(flash);
    accDash(flash);
  }, accFatal);
}
function applyMe(me) {
  if (me.perfil) {
    var i = D.pid ? D.pid.indexOf(me.perfil.poblacion_base_id) : -1;
    if (i >= 0) C.home = dpob(D.pobs[i]);
    if (me.perfil.radio_km) C.rad = me.perfil.radio_km;
  }
  if (D.pid) {
    var server = {}; me.zonas.forEach(function (id) { var i = D.pid.indexOf(id); if (i >= 0) { var n = dpob(D.pobs[i]); server[n] = 1; favs.add(n); } });
    favs.forEach(function (n) { if (!server[n]) { var id = pidOfName(n); if (id != null) ACC.setZona(id, true)['catch'](function () {}); } });
    saveFavs();
  }
}

/* paso 1 y 2 del alta: buscar las filas y confirmarlas (se puede estar en varios cuerpos a la vez).
   opts.test = modo prueba de administrador: sustituye el nombre, las filas y la población de la cuenta. */
function accAlta(flash, opts) {
  var r = accRoot(); if (!r) return;
  var test = !!(opts && opts.test);
  var lw = weeks.filter(function (w) { return w.filas != null; }).pop();
  var homesHtml = '<div class="field"><label for="n-home">' + (test ? 'Población' : 'Tu población') + '</label><select class="input" id="n-home">' + D.pobs.map(function (p) { return { n: dpob(p) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); }).map(function (h) { return '<option value="' + esc(h.n) + '"' + (h.n === C.home ? ' selected' : '') + '>' + esc(h.n) + '</option>'; }).join('') + '</select><p class="hint" style="margin-top:6px">' + (test ? 'Solo para pruebas.' : 'Donde vives o desde donde te mueves. Se usa para ordenar las ofertas por distancia. Se elige una sola vez: después solo la puede cambiar un administrador.') + '</p></div>';
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>' + (test ? 'Modo prueba' : 'Encuentra tu fila') + '</h2><p class="hint">' + (test ? 'Solo administradores. Escribe el nombre de otra persona del listado: sustituye el nombre, las filas y la población de tu cuenta para que puedas probar la web como si fueras esa persona.' : 'Escribe tu nombre y apellidos como salen en el listado oficial. Se busca en el último listado completo') + (lw && !test ? ' (convocatoria ' + lw.c + '/2026)' : '') + (test ? '' : '.') + '</p></div></div>' +
    msg(flash) +
    '<form class="form" id="n-f" novalidate style="margin-top:12px"><div class="field"><label for="n-nombre">Nombre y apellidos</label><input class="input" id="n-nombre" type="text" autocomplete="name" placeholder="Por ejemplo: María García López" required></div>' + homesHtml + '<div id="f-msg"></div><div class="row"><button class="btn primary" type="submit">Buscar mi fila</button>' + (test ? '<button class="btn" type="button" id="n-cancel">Cancelar</button>' : '') + '</div></form>' +
    '<div id="n-out" style="margin-top:14px;display:grid;gap:10px"></div></section>' +
    '<section class="callout"><b>Tu nombre se guarda en tu cuenta, y solo lo ves tú.</b> Sirve para mostrarlo en tu pantalla. Para reconocer tu fila se usa un código que no se puede deshacer: los listados de la web no guardan nombres. Puedes escribirlo con o sin acentos y con los apellidos en cualquier orden. Solo aparecen los cuerpos que tuvieron ofertas esa semana. Tienes un máximo de 20 búsquedas al día.</section>';
  if (test) $('#n-cancel').addEventListener('click', function () { A.view = 'main'; accLoad(); });
  submitForm($('#n-f'), function () {
    var nombre = $('#n-nombre').value.trim(); A.nombre = nombre; $('#n-out').innerHTML = '';
    if (nombre.length < 6) throw new Error('Escribe nombre y apellidos.');
    return ACC.buscar(nombre).then(function (rows) {
      $('#f-msg').innerHTML = '';
      if (!rows.length) { $('#n-out').innerHTML = '<div class="msg">No hemos encontrado ese nombre en el último listado. Prueba con los dos apellidos, o revisa cómo sale escrito en el PDF. Si tu cuerpo no tuvo ofertas esa semana, no aparece en el listado.</div>'; return; }
      $('#n-out').innerHTML = '<p class="hint">' + (rows.length > 1 ? 'Esto es lo que hemos encontrado. Puedes estar en varios cuerpos a la vez: deja marcadas todas las filas que sean tuyas.' : 'Esto es lo que hemos encontrado. Confirma que eres tú:') + '</p>' + rows.map(function (x, i) {
        return '<label class="cand"><span class="candck"><input type="checkbox" data-ck="' + i + '" checked><span><b>' + esc(cuNombre(x.cuerpo)) + ' · grupo ' + x.grupo + '</b><span class="muted">Puesto ' + x.posicion_en_grupo + ' de ' + x.personas_en_grupo + ' en tu grupo (convocatoria ' + x.convocatoria + '/2026)</span></span></span></label>';
      }).join('') + '<div class="row"><button class="btn primary" type="button" id="n-ok">' + (rows.length > 1 ? 'Soy yo en las filas marcadas' : 'Soy yo') + '</button></div>';
      var cks = $$('input[data-ck]', $('#n-out')), okb = $('#n-ok'), lbl = okb.textContent;
      function marcadas() { return rows.filter(function (x, i) { return cks[i].checked; }); }
      function refresca() { okb.disabled = !marcadas().length; }
      cks.forEach(function (c) { c.addEventListener('change', refresca); }); refresca();
      okb.addEventListener('click', function () {
        var elegidas = marcadas(); if (!elegidas.length) return;
        okb.disabled = true; okb.textContent = 'Un momento…';
        var nombreTecleado = A.nombre;
        (test ? ACC.adminReiniciar() : Promise.resolve()).then(function () {
          return elegidas.reduce(function (p, x) { return p.then(function () { return ACC.confirmar(nombreTecleado, x.cuerpo, x.orden); }); }, Promise.resolve());
        }).then(function () {
          guardaNombre(nombreTecleado); ACC.guardarNombre(nombreTecleado)['catch'](function () {}); A.nombre = ''; var h = $('#n-home'); if (h && h.value) { C.home = h.value; store.set('acc', C); }
          var id = pidOfName(C.home), g = id != null ? ACC.saveProfile({ poblacion_base_id: id, radio_km: C.rad }) : Promise.resolve();
          return g['catch'](function () {}).then(function () { A.view = 'main'; accLoad({ ok: test ? 'Listo. Tu cuenta es ahora la de la persona que has buscado (modo prueba).' : 'Listo. Ya tienes tu área personal.' }); });
        }, function (e) { okb.disabled = false; okb.textContent = lbl; $('#f-msg').innerHTML = msg({ err: e.message }); });
      });
    });
  });
}

/* El nombre se guarda en la cuenta (perfiles.nombre, solo lo ve su dueño) y, como copia, en este navegador. Los listados solo guardan huellas. */
function nombreLocal() { var m = store.get('nom', {}); return (ACC && m[ACC.email()]) || ''; }
function nombreGuardado() { return (A.me && A.me.perfil && A.me.perfil.nombre) || nombreLocal(); }
function guardaNombre(n) { n = (n || '').replace(/\s+/g, ' ').trim(); if (!n || !ACC) return; var m = store.get('nom', {}); m[ACC.email()] = n; store.set('nom', m); }
function olvidaNombre() { if (!ACC) return; var m = store.get('nom', {}); delete m[ACC.email()]; store.set('nom', m); }
function bonito(n) {
  if (n !== n.toUpperCase() && n !== n.toLowerCase()) return n;
  return n.toLowerCase().replace(/(^|[\s,\-'])(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }).replace(/\s(De|Del|La|Las|Los|Y|E)(?=[\s,])/g, function (m, w) { return ' ' + w.toLowerCase(); });
}

/* área personal */
function accCard(withDelete) {
  return '<section class="card"><h3>Mi cuenta</h3><p class="hint">Sesión iniciada como <b>' + esc(ACC.email()) + '</b>.</p>' +
    '<div class="row" style="margin-top:10px"><button class="btn small" type="button" id="a-out">Cerrar sesión</button>' + (withDelete !== false ? '<button class="btn small danger" type="button" id="a-del">Borrar mi cuenta</button>' : '') + '</div>' +
    '<div id="del-box" hidden style="margin-top:12px;display:grid;gap:10px"><p>Se borrarán tu cuenta, tu fila guardada, tus zonas y tus preferencias. No se puede deshacer. Escribe <b>BORRAR</b> para confirmar.</p>' +
    '<div class="row"><input class="input" id="del-t" type="text" autocomplete="off" aria-label="Escribe BORRAR" style="max-width:180px"><button class="btn small danger" type="button" id="del-ok" disabled>Borrar para siempre</button></div><div id="del-msg"></div></div></section>';
}
function bindAccCard() {
  var o = $('#a-out'); if (o) o.addEventListener('click', function () { ACC.signOut().then(function () { A.me = null; A.admin = null; A.view = 'main'; A.mode = 'in'; syncAcct(); accAuth(); }); });
  var d = $('#a-del'); if (!d) return;
  var box = $('#del-box'); box.hidden = true; box.style.display = '';
  d.addEventListener('click', function () { box.hidden = !box.hidden; if (!box.hidden) $('#del-t').focus(); });
  $('#del-t').addEventListener('input', function (e) { $('#del-ok').disabled = e.target.value.trim().toUpperCase() !== 'BORRAR'; });
  $('#del-ok').addEventListener('click', function () {
    var b = this; b.disabled = true; b.textContent = 'Borrando…';
    ACC.borrar().then(function () { olvidaNombre(); A.admin = null; A.view = 'main'; syncAcct(); A.me = null; A.mode = 'in'; accAuth({ ok: 'Tu cuenta y tus datos se han borrado.' }); },
      function (e) { b.disabled = false; b.textContent = 'Borrar para siempre'; $('#del-msg').innerHTML = msg({ err: e.message }); });
  });
}
function accAjustes(flash) {
  var r = accRoot(); if (!r) return;
  var nom = nombreGuardado();
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>Ajustes</h2><p class="hint">' + esc(ACC.email()) + (A.admin ? ' · <b>Administrador</b>' : '') + '</p></div><button class="btn small" type="button" id="aj-back">← Volver a mi puesto</button></div>' + msg(flash) + '</section>' +
    '<section class="card"><h3>Mi nombre</h3>' + (nom
      ? '<p style="margin-top:8px"><b>' + esc(bonito(nom)) + '</b></p><p class="hint" style="margin-top:6px">Se guarda en tu cuenta y solo lo ves tú; sale arriba en cualquier dispositivo. ' + (A.admin ? 'Para cambiarlo, usa el modo prueba de más abajo.' : 'El nombre de la cuenta solo lo puede cambiar un administrador.') + '</p>'
      : '<p class="hint" style="margin-top:6px">Escríbelo como aparece en el listado oficial y saldrá arriba en cualquier dispositivo. Se guarda en tu cuenta y solo lo ves tú.</p><div id="nom-msg" style="margin-top:8px"></div><div class="row" style="margin-top:10px"><input class="input" id="nom-in" type="text" autocomplete="name" placeholder="Tu nombre y apellidos" style="max-width:320px"><button class="btn small primary" type="button" id="nom-ok">Guardar</button></div>') + '</section>' +
    '<section class="card"><h3>Población</h3><p style="margin-top:8px"><b>' + esc(C.home) + '</b></p><p class="hint" style="margin-top:6px">Se elige una sola vez, al registrarte. ' + (A.admin ? 'Como administrador puedes cambiarla desde tu pantalla o en el modo prueba.' : 'Solo la puede cambiar un administrador.') + '</p></section>' +
    (A.admin ? '<section class="card"><h3>Administración</h3><div class="row" style="margin-top:10px"><a class="btn small primary" href="admin.html">Subir los PDF de la semana</a><button class="btn small" type="button" id="aj-us">Usuarios: inscritos, pagos e invitaciones</button><button class="btn small" type="button" id="aj-buz">Sugerencias y averías</button><button class="btn small" type="button" id="aj-tst">Testers de Google Play</button><button class="btn small" type="button" id="aj-test">Modo prueba: cambiar nombre y población</button></div></section>' : '') +
    '<section class="card" id="tgp-card"></section>' +
    '<section class="card" id="alerts-card"></section>' +
    accCard(true);
  bindAccCard(); initAlertas(); initTgPersonal($('#tgp-card'));
  if (GO_AL) { GO_AL = false; var ac = $('#alerts-card'); if (ac) setTimeout(function () { ac.scrollIntoView({ behavior: 'smooth', block: 'start' }); ac.classList.add('seg-flash'); }, 150); }
  $('#aj-back').addEventListener('click', function () { A.view = 'main'; accLoad(); });
  var t = $('#aj-test'); if (t) t.addEventListener('click', function () { A.view = 'test'; accLoad(); });
  var tu = $('#aj-us'); if (tu) tu.addEventListener('click', function () { A.view = 'usuarios'; accLoad(); });
  var tb = $('#aj-buz'); if (tb) tb.addEventListener('click', function () { A.view = 'buzon'; accLoad(); });
  var tt = $('#aj-tst'); if (tt) tt.addEventListener('click', function () { A.view = 'testers'; accLoad(); });
  var ok = $('#nom-ok');
  if (ok) {
    var inp = $('#nom-in');
    var guardar = function () {
      var v = inp.value.trim(); if (v.length < 3) return;
      ok.disabled = true;
      ACC.guardarNombre(v).then(function () { guardaNombre(v); if (A.me) { if (!A.me.perfil) A.me.perfil = {}; A.me.perfil.nombre = v.replace(/\s+/g, ' '); } accAjustes({ ok: 'Nombre guardado en tu cuenta.' }); },
        function (e) { ok.disabled = false; $('#nom-msg').innerHTML = msg({ err: (e && e.message) || 'No se pudo guardar el nombre.' }); });
    };
    ok.addEventListener('click', guardar); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guardar(); } });
  }
}
function finDe(ts) { var d = new Date(new Date(ts).getTime() - 1); return d.getDate() + ' ' + MES[d.getMonth()] + ' ' + d.getFullYear(); }
function subState() {
  var s = A.me && A.me.suscripcion, now = new Date();
  var paid = !!(s && s.pagado_hasta && new Date(s.pagado_hasta + 'T23:59:59') >= now);
  var trial = !!(s && new Date(s.prueba_fin) > now);
  var left = trial ? Math.max(1, Math.ceil((new Date(s.prueba_fin) - now) / 86400000)) : 0;
  var promo = !!(trial && now < GRATIS_FIN && new Date(s.prueba_fin) >= GRATIS_FIN); // acceso gratuito hasta el 31-dic-2026
  return { paid: paid, trial: trial, promo: promo, left: left, s: s, ok: paid || trial };
}
function accDash(flash) {
  var r = accRoot(); if (!r) return;
  var st = subState();
  var chip = st.paid ? '<span class="pill ok">Acceso hasta el ' + fmtD(st.s.pagado_hasta) + '</span>' : st.promo ? '<span class="pill ok">Gratis hasta el ' + finDe(st.s.prueba_fin) + '</span>' : st.trial ? '<span class="pill ok">Prueba gratuita · ' + (st.left === 1 ? 'queda 1 día' : 'quedan ' + st.left + ' días') + '</span>' : '<span class="pill warn">Acceso gratuito terminado</span>';
  var nom = nombreGuardado();
  var head = '<section class="card"><div class="sec-h"><div><h2>' + esc(nom ? bonito(nom) : 'Mi puesto') + '</h2><p class="hint">' + (nom ? 'Mi puesto · ' : '') + esc(ACC.email()) + (nom ? '' : ' · <a href="#cuenta" data-goaj>Poner mi nombre</a>') + '</p></div><div class="row" style="gap:8px;align-items:center"><a class="btn small" href="#cuenta" data-goinv>Invita y gana tu año gratis</a>' + chip + '</div></div>' +
    msg(flash) + '</section>';
  if (!st.ok) return accPaywall(head);
  if (!st.paid && st.promo) head += payBox(true);
  r.innerHTML = head + '<div class="card empty" role="status">Cargando tu posición…</div>'; bindPay(r);
  Promise.all([ACC.posicion(), ACC.historial(), ACC.miDestino ? ACC.miDestino()['catch'](function () { return []; }) : []]).then(function (res) {
    A.pos = res[0]; A.hist = res[1]; A.dest = (res[2] || []).slice().sort(function (a, b) { return b.anio - a.anio || b.convocatoria - a.convocatoria; }); if (A.sel >= A.pos.length) A.sel = 0; drawDash(head); },
    function (e) { if (e.sinAcceso) accPaywall(head); else accFatal(e); });
}
/* ---------- Pago (Stripe Checkout desde la web) ---------- */
var PAGO_ERR = { ya_pagado: 'Ya tienes pagado el año 2027. Recarga la página.', sin_sesion: 'Tu sesión ha caducado. Vuelve a entrar e inténtalo de nuevo.', stripe_no_configurado: 'El pago todavía no está activado. Prueba más tarde.' };
function payBox(compacto) {
  var cab = compacto
    ? '<p class="eyebrow">Asegura tu 2027</p><h3 style="margin-top:4px">Sigue con tu seguimiento personalizado todo el año 2027</h3><p class="hint" style="margin-top:6px">Ahora es gratis hasta el 31 de diciembre. Si pagas ya, no pierdes nada: tu acceso sigue sin cortes hasta el 31 de diciembre de 2027.</p>'
    : '';
  var cuerpo = EN_APP
    ? '<p class="hint" style="margin-top:10px">El pago desde la app de Android estará disponible muy pronto.</p>'
    : '<div class="pay-precio"><b class="num">9,99 €</b><span>todo el año 2027 · pago único, sin renovación automática · IVA incluido</span></div>' +
      '<label class="pay-ok"><input type="checkbox" id="pay-acepto"> <span>He leído las <a href="condiciones-venta.html" target="_blank" rel="noopener">condiciones de venta</a> y quiero el acceso desde ya. Sé que, por ser un servicio digital que empieza al momento, pierdo el derecho de desistimiento.</span></label>' +
      '<div class="row" style="margin-top:10px"><button class="btn primary" type="button" id="pay-btn" disabled>Pagar 9,99 €</button><span class="hint">Pago seguro con Stripe: tarjeta, Apple Pay o Google Pay.</span></div>' +
      '<div id="pay-msg" role="status" style="margin-top:8px"></div>';
  return compacto ? '<section class="card pay-card">' + cab + cuerpo + '</section>' : cuerpo;
}
function bindPay(root) {
  var b = $('#pay-btn', root), c = $('#pay-acepto', root); if (!b || b.dataset.ok) return;
  b.dataset.ok = '1';
  c.addEventListener('change', function () { b.disabled = !c.checked; });
  b.addEventListener('click', function () {
    var m = $('#pay-msg', root);
    b.disabled = true; m.innerHTML = msg({ ok: 'Abriendo el pago seguro…' });
    ACC.crearPago().then(function (j) {
      if (j && j.ok && j.url) { location.href = j.url; return; }
      b.disabled = false; m.innerHTML = msg({ err: PAGO_ERR[j && j.error] || 'No se ha podido abrir el pago. Inténtalo de nuevo en un momento.' });
    }, function (e) { b.disabled = false; m.innerHTML = msg({ err: (e && e.message) || 'No se ha podido abrir el pago.' }); });
  });
}
function pagoFlash() {
  var p = PAGO;
  if (p === 'cancelado') { PAGO = null; return { err: 'Has cancelado el pago. No se te ha cobrado nada.' }; }
  if (subState().paid) { PAGO = null; return { ok: '¡Pago correcto! Ya tienes tu acceso hasta el ' + fmtD(A.me.suscripcion.pagado_hasta) + '. Gracias por apoyar JusticiaCV.' }; }
  if (PAGO_ESPERA >= 12) { PAGO = null; return { err: 'Tu pago se está procesando. Si en unos minutos no aparece, escríbenos desde «Sugerencias o averías».' }; }
  PAGO_ESPERA++;
  setTimeout(function () {
    ACC.me().then(function (m) {
      var pagado = m && m.suscripcion && m.suscripcion.pagado_hasta && new Date(m.suscripcion.pagado_hasta + 'T23:59:59') >= new Date();
      if (pagado || PAGO_ESPERA >= 12) { if ((location.hash || '') === '#cuenta') accLoad(); else PAGO = null; } else pagoFlash();
    }, function () { if ((location.hash || '') === '#cuenta') accLoad(); });
  }, 2500);
  return { ok: 'Confirmando tu pago con Stripe…' };
}
function accPaywall(head) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = head + '<section class="card"><h2>Tu acceso gratuito ha terminado</h2><p style="margin-top:8px">Para seguir viendo tu posición, quién tienes delante y las ofertas cerca de ti, el área personal cuesta <b class="num">9,99 €</b> por todo el año 2027, sin renovación automática.</p>' +
    payBox(false) +
    '<p class="hint" style="margin-top:10px">Mientras tanto sigues teniendo gratis las ofertas, las zonas y los datos.</p></section>' + invCard();
  bindInv(); bindPay(r);
}
function drawDash(head) {
  var r = accRoot(); if (!r) return;
  setTimeout(function () { bindPay(r); }, 0);
  var rows = A.pos, lw = weeks.filter(function (w) { return w.filas != null; }).pop();
  var dest = (A.dest || [])[0] || null;
  if (!rows.length) {
    var hAll = (A.hist || []).slice().sort(function (a, b) { return a.convocatoria - b.convocatoria; }), ult = hAll[hAll.length - 1];
    var trabajando = dest || (ult && ult.estado === 'adjudicada');
    r.innerHTML = head + (dest ? destinoCard(dest, true) : trabajando
      ? '<section class="card"><p class="eyebrow">Estás trabajando</p><h3 style="margin-top:4px">Te adjudicaron una oferta en la convocatoria ' + ult.convocatoria + '/2026 (grupo ' + ult.grupo + ')</h3><p class="hint" style="margin-top:8px">Has salido de la lista, como pasa siempre unas dos semanas después de una adjudicación. Cuando termines volverás a aparecer (si venías del grupo 3 o 4, normalmente en el grupo 2) y aquí volverás a ver tu puesto.</p></section>'
      : '<section class="card"><h3>No aparecemos en el último listado</h3><p style="margin-top:8px">Tu fila guardada no está en el último listado completo' + (lw ? ' (convocatoria ' + lw.c + '/2026)' : '') + '. Puede ser que tu cuerpo no tuviera ofertas esa semana, ya que el listado solo incluye los cuerpos con ofertas, o que hayas salido de la lista.</p></section>') +
      (hAll.length ? '<section class="card"><h3>Tu evolución</h3><p class="hint">Tu puesto dentro de tu grupo en cada listado completo en el que apareciste.</p><div class="chart" id="histchart" style="margin-top:8px"></div></section>' : '') +
      nemCard() + testerCard() + invCard();
    if (hAll.length) histChart($('#histchart'), hAll);
    bindAccCard(); bindInv(); bindTester();
    return;
  }
  var cur = rows[A.sel] || rows[0], S = { cu: cur.cuerpo, g: cur.grupo, pos: cur.posicion_en_grupo };
  var sel = '';
  var homes = D.pobs.map(function (p, i) { return { i: i, n: dpob(p) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
  var hist = A.hist.filter(function (x) { return x.cuerpo === cur.cuerpo; });
  var resumen = rows.map(function (x, i) {
    var inner = '<b>' + esc(cuNombre(x.cuerpo)) + ' · grupo ' + x.grupo + '</b><span>Puesto <b class="num">' + x.posicion_en_grupo.toLocaleString('es-ES') + '</b> de <span class="num">' + x.personas_en_grupo.toLocaleString('es-ES') + '</span> en tu grupo</span><span class="pill' + (x.estado === 'adjudicada' ? ' ok' : '') + '">' + esc(ESTADO[x.estado] || x.estado) + '</span>';
    return rows.length > 1 ? '<button type="button" class="mytop" data-sel="' + i + '" aria-pressed="' + (i === A.sel) + '">' + inner + '</button>' : '<div class="mytop">' + inner + '</div>';
  }).join('') + '<p class="muted" style="margin-top:10px" id="pob-box">Convocatoria <span class="num">' + cur.convocatoria + '</span> · Población: <b>' + esc(C.home) + '</b>' + (A.admin ? ' <button class="linkbtn" type="button" id="b-pob">Cambiar</button>' : '') + '</p>';
  var __go = GO_NEM; GO_NEM = false;
  var destReciente = dest && dest.anio === new Date(last.f).getFullYear() && dest.convocatoria >= last.c - 2;
  r.innerHTML = head.replace('</section>', '') + sel + resumen + '</section>' + (destReciente ? destinoCard(dest, false) : '') + nemCard() +
    '<section id="acc-out" style="display:grid;gap:22px"></section>' +
    '<section class="card"><h3>Tu evolución</h3><p class="hint">Tu puesto dentro de tu grupo en cada listado completo. Si cambias de grupo, el puesto se cuenta desde el principio del grupo nuevo.</p><div class="chart" id="histchart" style="margin-top:8px"></div>' +
    '<div class="legend" style="margin-top:6px"><span><i class="sw" style="background:var(--c-none);border-radius:50%"></i>No pides ofertas</span><span><i class="sw" style="background:var(--c-vac);border-radius:50%"></i>Pides y no te toca</span><span><i class="sw" style="background:var(--c-ref);border-radius:50%"></i>Adjudicada</span></div>' +
    tableToggle('tbl-hist', ['Convocatoria', 'Fecha', 'Grupo', 'Puesto en el grupo', 'Estado'], hist.map(function (x) { return [x.convocatoria + '/2026', fmtD(x.fecha), x.grupo, x.posicion_en_grupo, ESTADO[x.estado] || x.estado]; })) + '</section>' +
    testerCard() +
    '<section class="card" id="tgp-card"></section>' +
    '<section class="card"><div class="sec-h"><h3>Avisos en el móvil</h3><a class="btn small" href="#cuenta" data-goaj>Configurar</a></div><p class="hint">Recibe un aviso en el móvil cuando salgan ofertas o adjudicaciones. Se activa en Mi cuenta → Ajustes → Avisos.</p></section>' +
    invCard() +
    '<section class="card"><h3>Mis cuerpos</h3><div class="row" style="margin-top:8px">' + (A.me.listas || []).map(function (l) { return '<span class="pill ok">' + esc(cuNombre(l.cuerpo)) + '</span>'; }).join('') + '</div><p class="hint" style="margin-top:10px">El listado solo incluye los cuerpos que tienen ofertas cada semana. Si estás en alguno más que aún no sale, pulsa el botón: buscamos tu nombre otra vez, sin que tengas que escribirlo.</p><div class="row" style="margin-top:10px"><button class="btn small" type="button" id="b-add">Buscar mis otros cuerpos</button></div><div id="add-msg" style="margin-top:10px"></div></section>' +
    '';
  if (__go) { var nc = $('#nem-card'); if (nc) { nc.classList.add('flash'); setTimeout(function () { nc.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); } }
  $('#b-add').addEventListener('click', function () {
    var b = this; b.disabled = true; b.textContent = 'Buscando…'; $('#add-msg').innerHTML = '';
    ACC.anadirCuerpos().then(function (rows) {
      if (rows && rows.length) { accLoad({ ok: 'Hemos añadido: ' + rows.map(function (x) { return cuNombre(typeof x === 'string' ? x : x.cuerpo_nuevo); }).join(', ') + '.' }); return; }
      b.disabled = false; b.textContent = 'Buscar mis otros cuerpos';
      $('#add-msg').innerHTML = '<div class="msg">No hemos encontrado tu nombre en ningún otro cuerpo del último listado' + (lw ? ' (convocatoria ' + lw.c + '/2026)' : '') + '. Solo salen los cuerpos que tienen ofertas esa semana: vuelve a probar cuando se publique el siguiente.</div>';
    }, function (e) { b.disabled = false; b.textContent = 'Buscar mis otros cuerpos'; $('#add-msg').innerHTML = msg({ err: e.message }); });
  });
  $$('button[data-sel]', r).forEach(function (b) { b.addEventListener('click', function () { A.sel = +b.dataset.sel; drawDash(head); }); });
  var bp = $('#b-pob');
  if (bp) bp.addEventListener('click', function () {
    $('#pob-box').innerHTML = '<label class="muted" for="c-home">Población:</label> <select class="input" id="c-home" style="max-width:260px;display:inline-block;margin-left:6px">' + homes.map(function (h) { return '<option value="' + esc(h.n) + '"' + (h.n === C.home ? ' selected' : '') + '>' + esc(h.n) + '</option>'; }).join('') + '</select>';
    var sl = $('#c-home'); sl.focus();
    sl.addEventListener('change', function (e) { C.home = e.target.value; store.set('acc', C); onProfile(); drawDash(head); });
  });
  bindTables(r); bindAccCard(); bindInv(); bindTester(); initTgPersonal($('#tgp-card'));
  renderCuenta($('#acc-out'), S);
  histChart($('#histchart'), hist);
}

/* ---- Testers de Google Play (14_testers.sql): quien usa Android deja su Gmail; el administrador lo añade en Play Console ---- */
function testerCard() {
  if (ES_IOS || !ACC || !ACC.miTester) return '';
  return '<section class="card" id="tst-card"><div class="sec-h"><div><p class="eyebrow">Google Play</p><h3 style="margin-top:4px">Ayúdanos a llegar a Google Play</h3></div><span class="pill" id="tst-pill" hidden></span></div>' +
    '<p class="hint" style="margin-top:6px">Para publicar la app en Google Play, Google pide que la prueben antes al menos 12 personas durante 14 días. Si usas Android, apúntate con tu cuenta de Google y te añadiremos como tester.</p>' +
    '<div id="tst-body" style="margin-top:10px"><p class="hint">Cargando…</p></div></section>';
}
function bindTester() {
  var box = $('#tst-body'); if (!box || !ACC || !ACC.miTester) return;
  var pinta = function (t, flash) {
    if (Array.isArray(t)) t = t[0] || null;
    if (!box.isConnected) return;
    var pill = $('#tst-pill');
    if (!t) {
      if (pill) pill.hidden = true;
      box.innerHTML = msg(flash) + '<div class="row"><input class="input" id="tst-mail" type="email" inputmode="email" autocomplete="email" placeholder="tucuenta@gmail.com" aria-label="Tu cuenta de Google (Gmail)" style="max-width:300px"><button class="btn primary small" type="button" id="tst-ok">Apuntarme como tester</button></div>' +
        '<p class="hint" style="margin-top:6px">Tiene que ser la cuenta de Google con la que usas Google Play en tu móvil (normalmente tu Gmail). Solo la usamos para añadirte a la prueba.</p>';
      var go = function () {
        var v = $('#tst-mail').value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { pinta(null, { err: 'Escribe un correo válido.' }); return; }
        $('#tst-ok').disabled = true;
        ACC.apuntarmeTester(v).then(function () { return ACC.miTester(); }).then(function (x) { pinta(x, { ok: '¡Gracias! Te hemos apuntado.' }); },
          function (e) { pinta(null, { err: (e && e.message) || 'No se ha podido guardar.' }); });
      };
      $('#tst-ok').addEventListener('click', go); $('#tst-mail').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      return;
    }
    if (pill) { pill.hidden = false; pill.className = 'pill ok'; pill.textContent = t.anadido ? 'Ya eres tester' : 'Apuntado'; }
    box.innerHTML = msg(flash) + '<p>Cuenta de Google: <b>' + esc(t.gmail) + '</b></p>' +
      (t.anadido
        ? '<ol style="margin:8px 0 0 18px;display:grid;gap:6px"><li>Abre este enlace <b>con esa cuenta</b> y pulsa «Convertirse en tester».<div class="row" style="margin-top:6px"><a class="btn primary small" href="' + PLAY_TEST_URL + '" target="_blank" rel="noopener noreferrer">Unirme a la prueba ↗</a></div></li>' +
          '<li>Instala la app desde Google Play. Si tenías el APK descargado de la web, <b>desinstálalo antes</b> (Android no deja tener las dos).<div class="row" style="margin-top:6px"><a class="btn small" href="' + PLAY_URL + '" target="_blank" rel="noopener noreferrer">Abrir en Google Play ↗</a></div></li>' +
          '<li>Úsala con normalidad, sobre todo los viernes (listado provisional) y los martes (adjudicación). Si ves algo, cuéntanoslo en «Sugerencias o averías».</li></ol>'
        : '<p class="hint" style="margin-top:6px">En uno o dos días te añadiremos en Google Play. Entonces aquí te saldrá el enlace para unirte e instalar la app desde Google Play.</p>') +
      '<div class="row" style="margin-top:10px"><button class="btn small" type="button" id="tst-out">' + (t.anadido ? 'Dejar de ser tester' : 'Cambiar o quitar mi correo') + '</button></div>';
    $('#tst-out').addEventListener('click', function () { this.disabled = true; ACC.apuntarmeTester('').then(function () { pinta(null, { ok: 'Hecho. Puedes volver a apuntarte cuando quieras.' }); }); });
  };
  ACC.miTester().then(function (r) { pinta(r); }, function () { box.innerHTML = '<p class="hint">No disponible ahora mismo.</p>'; });
}
function accTesters(flash) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>Testers de Google Play</h2><p class="hint">Solo administradores. Personas que se han apuntado desde Mi puesto con su cuenta de Google.</p></div><button class="btn small" type="button" id="ts-back">← Ajustes</button></div>' + msg(flash) +
    '<ol class="hint" style="margin:10px 0 0 18px;display:grid;gap:4px"><li>Pulsa <b>«Copiar correos pendientes»</b>.</li><li>Play Console → Prueba cerrada → Testers → tu lista de correo → <b>pega</b> los correos y guarda.</li><li>Vuelve aquí y pulsa <b>«Marcar pendientes como añadidos»</b>: a esas personas les saldrá en Mi puesto el enlace para unirse.</li></ol>' +
    '<p class="hint" style="margin-top:8px">Enlace de la prueba (por si quieres enviarlo tú): <span class="mono">' + esc(PLAY_TEST_URL) + '</span></p>' +
    '<div class="row" style="margin-top:10px"><button class="btn small primary" type="button" id="ts-copy">Copiar correos pendientes</button><button class="btn small" type="button" id="ts-mark">Marcar pendientes como añadidos</button><button class="btn small" type="button" id="ts-all">Copiar todos los correos</button></div><div id="ts-msg" style="margin-top:8px"></div></section>' +
    '<section class="card"><div id="ts-out"><p class="hint">Cargando…</p></div></section>';
  $('#ts-back').addEventListener('click', function () { A.view = 'ajustes'; accLoad(); });
  if (!ACC.adminTesters) { $('#ts-out').innerHTML = '<p class="hint">Recarga la página (Ctrl+F5).</p>'; return; }
  ACC.adminTesters().then(function (l) {
    l = l || [];
    var pend = l.filter(function (t) { return !t.anadido; }).map(function (t) { return t.gmail; }), m = $('#ts-msg');
    var copiar = function (lista) {
      if (!lista.length) { m.innerHTML = msg({ ok: 'No hay correos que copiar.' }); return; }
      var txt = lista.join(', '), ok = function () { m.innerHTML = msg({ ok: lista.length + (lista.length === 1 ? ' correo copiado' : ' correos copiados') + '. Pégalos en Play Console.' }); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { m.innerHTML = '<textarea class="input" rows="3" readonly>' + esc(txt) + '</textarea>'; });
      else m.innerHTML = '<textarea class="input" rows="3" readonly>' + esc(txt) + '</textarea>';
    };
    $('#ts-copy').addEventListener('click', function () { copiar(pend); });
    $('#ts-all').addEventListener('click', function () { copiar(l.map(function (t) { return t.gmail; })); });
    $('#ts-mark').addEventListener('click', function () {
      if (!pend.length) { m.innerHTML = msg({ ok: 'No hay pendientes.' }); return; }
      this.disabled = true; ACC.adminTestersMarcar(pend, true).then(function () { accTesters({ ok: 'Marcados ' + pend.length + ' como añadidos.' }); }, function (e) { m.innerHTML = msg({ err: e.message }); });
    });
    var ana = l.length - pend.length;
    $('#ts-out').innerHTML = '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))"><div class="kpi"><b class="num">' + l.length + '</b><span>apuntados</span></div><div class="kpi"><b class="num">' + pend.length + '</b><span>pendientes de añadir</span></div><div class="kpi"><b class="num">' + ana + '</b><span>añadidos en Play</span></div></div>' +
      (l.length ? '<div class="tbl-wrap" style="margin-top:12px"><table class="t us"><thead><tr><th>Cuenta de Google</th><th>Persona</th><th>Apuntado</th><th>Estado</th><th>Último uso</th></tr></thead><tbody>' + l.map(function (t) {
        return '<tr><td class="mono">' + esc(t.gmail) + '</td><td>' + esc(t.nombre ? bonito(t.nombre) : '—') + '<br><span class="muted">' + esc(t.email || '') + '</span></td><td class="num">' + fdt(t.creado) + '</td><td>' + (t.anadido ? '<span class="pill ok">Añadido ' + fdt(t.anadido) + '</span>' : '<span class="pill warn">Pendiente</span>') + '</td><td>' + (t.ultimo_origen ? usOri(t.ultimo_origen) + '<br><span class="muted">' + fdt(t.ultimo_origen_el, true) + '</span>' : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="hint" style="margin-top:10px">Aún no se ha apuntado nadie.</p>');
  }, function (e) { $('#ts-out').innerHTML = msg({ err: 'No se ha podido cargar: ' + ((e && e.message) || 'error') + '. ¿Has ejecutado 14_testers.sql?' }); });
}

/* ---- Ruta a una oferta: mapa desde tu población, km y tiempo aproximados y enlace a Google Maps ---- */
var RUTA = { o: null, desde: null, volver: '#ofertas' };
var RUTA_ICO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:6px;vertical-align:-3px"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
document.addEventListener('click', function (ev) {
  var b = ev.target.closest ? ev.target.closest('[data-ruta]') : null; if (!b) return;
  ev.preventDefault();
  var k = b.dataset.ruta.split('-'), o = allOffers.filter(function (x) { return x.c === +k[0] && String(x.id) === k[1]; })[0]; if (!o) return;
  RUTA.o = o; RUTA.desde = null; RUTA.volver = location.hash || '#ofertas';
  if (ACC) { A.view = 'ruta'; if (location.hash !== '#cuenta') location.hash = '#cuenta'; else accLoad(); }
});
function rutaCalc(a, b) {
  var recta = km(a, b);
  if (recta < 1) return { recta: 0, carretera: 0, min: 0 };
  var carretera = Math.max(recta + 1, recta * 1.3);                       // las carreteras dan rodeos: ~30 % más que en línea recta
  var vel = carretera < 15 ? 45 : carretera < 60 ? 70 : carretera < 150 ? 90 : 100;   // km/h medios: ciudad, comarcal, autovía
  return { recta: recta, carretera: carretera, min: Math.round(carretera / vel * 60 + 5) };
}
function minTxt(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min'; }
function accRuta(flash) {
  var r = accRoot(); if (!r) return;
  var o = RUTA.o, hi = RUTA.desde != null ? RUTA.desde : homeIdx(), h = D.xy[hi], d = D.xy[o.pi], x = rutaCalc(h, d);
  var desdeN = dpob(D.pobs[hi]), provH = D.provs[hi];
  var dest = 'Juzgados de ' + o.pob + (o.prov !== 'Sin provincia' ? ', ' + o.prov : '');   // Google encuentra mejor el edificio así que con el nombre del órgano
  var gm = function (modo) { return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(desdeN + (provH && provH !== 'Sin provincia' ? ', ' + provH : '') + ', España') + '&destination=' + encodeURIComponent(dest + ', España') + '&travelmode=' + modo; };
  var homes = D.pobs.map(function (p, i) { return { i: i, n: dpob(p) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
  var misma = x.recta === 0;
  r.innerHTML = '<section class="card"><div class="sec-h"><div><p class="eyebrow">Cómo llegar</p><h2 style="margin-top:4px">' + esc(o.centro) + '</h2><p class="hint">' + esc(o.pob) + (o.prov !== 'Sin provincia' ? ' · ' + esc(o.prov) : '') + '</p></div><button class="btn small" type="button" id="ru-back">← Volver</button></div>' + msg(flash) +
    '<div class="row" style="margin-top:8px">' + pillTipo(o.tipo) + '<span class="pill">' + CUN[o.cu] + '</span>' + resPill(o) + '<span class="muted num">Conv. ' + o.c + '/2026 · <span class="mono">' + o.id + '</span></span></div>' +
    '<div class="field" style="margin-top:12px;max-width:320px"><label for="ru-desde">Desde</label><select class="input" id="ru-desde">' + homes.map(function (q) { return '<option value="' + q.i + '"' + (q.i === hi ? ' selected' : '') + '>' + esc(q.n) + (q.i === homeIdx() ? ' (tu población)' : '') + '</option>'; }).join('') + '</select></div>' +
    (misma ? '<p style="margin-top:12px"><b>Está en tu misma población.</b></p>' :
    '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))"><div class="kpi"><b class="num">≈ ' + Math.round(x.carretera) + ' km</b><span>por carretera</span></div><div class="kpi"><b class="num">≈ ' + minTxt(x.min) + '</b><span>en coche</span></div><div class="kpi"><b class="num">' + Math.round(x.recta) + ' km</b><span>en línea recta</span></div></div>' +
    '<p class="hint" style="margin-top:6px">Kilómetros y tiempo aproximados, calculados desde el centro de cada población. Para la ruta exacta y el tráfico de ahora, ábrelo en Google Maps.</p>') +
    '<div class="row" style="margin-top:12px"><a class="btn primary" href="' + esc(gm('driving')) + '" target="_blank" rel="noopener noreferrer">Abrir en Google Maps ↗</a><a class="btn" href="' + esc(gm('transit')) + '" target="_blank" rel="noopener noreferrer">En transporte público ↗</a></div></section>' +
    '<section class="card" style="padding:12px"><div class="map" id="ru-map" style="height:340px;cursor:default" role="img" aria-label="Mapa desde ' + esc(desdeN) + ' hasta ' + esc(o.pob) + '"><div class="mp-tiles"></div><svg id="ru-svg" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></svg>' +
    '<div class="mp-attr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© colaboradores de OpenStreetMap</a></div></div>' +
    '<div class="legend" style="margin-top:8px"><span><i class="dot" style="background:var(--brand)"></i>' + esc(desdeN) + '</span><span><i class="dot" style="background:var(--c-sus)"></i>' + esc(o.pob) + '</span></div></section>';
  $('#ru-back').addEventListener('click', function () { A.view = 'main'; var v = RUTA.volver; RUTA.o = null; if (v && v !== '#cuenta') location.hash = v; else accLoad(); });
  $('#ru-desde').addEventListener('change', function (e) { RUTA.desde = +e.target.value; accRuta(); });
  rutaMapa($('#ru-map'), h, d);
}
function rutaMapa(el, a, b) {
  if (!el) return;
  var W = el.clientWidth, H = el.clientHeight, pad = 60, z = ZMAX;
  for (; z > ZMIN; z--) { if (Math.abs(mercX(a[1], z) - mercX(b[1], z)) <= W - 2 * pad && Math.abs(mercY(a[0], z) - mercY(b[0], z)) <= H - 2 * pad) break; }
  z = Math.min(z, 12);
  var cx = (mercX(a[1], z) + mercX(b[1], z)) / 2, cy = (mercY(a[0], z) + mercY(b[0], z)) / 2, left = cx - W / 2, top = cy - H / 2, n = Math.pow(2, z), tl = $('.mp-tiles', el);
  for (var ty = Math.floor(top / 256); ty <= Math.floor((top + H) / 256); ty++) for (var tx = Math.floor(left / 256); tx <= Math.floor((left + W) / 256); tx++) {
    if (ty < 0 || ty >= n) continue;
    var im = new Image(); im.alt = ''; im.className = 'mp-t'; im.draggable = false; im.onerror = function () { this.style.visibility = 'hidden'; };
    im.style.transform = 'translate(' + Math.round(tx * 256 - left) + 'px,' + Math.round(ty * 256 - top) + 'px)';
    im.src = TILE_URL + z + '/' + (((tx % n) + n) % n) + '/' + ty + '.png'; tl.appendChild(im);
  }
  var p = function (q) { return [mercX(q[1], z) - left, mercY(q[0], z) - top]; }, pa = p(a), pb = p(b);
  $('#ru-svg', el).innerHTML = '<line x1="' + pa[0] + '" y1="' + pa[1] + '" x2="' + pb[0] + '" y2="' + pb[1] + '" stroke="#13295B" stroke-width="3" stroke-dasharray="8 6" stroke-linecap="round"/>' +
    '<circle cx="' + pa[0] + '" cy="' + pa[1] + '" r="9" fill="var(--brand)" stroke="#fff" stroke-width="3"/><circle cx="' + pb[0] + '" cy="' + pb[1] + '" r="9" fill="var(--c-sus)" stroke="#fff" stroke-width="3"/>';
}

/* ---- Dónde trabajas (13_destino.sql): la última oferta que te adjudicaron. Solo la ves tú. ---- */
var TIPO_N = { vacante: 'Vacante', sustitucion: 'Sustitución', refuerzo: 'Refuerzo' };
function destinoCard(d, fuera) {
  var fin = '';
  if (d.tipo === 'refuerzo' && d.observaciones) { var m = String(d.observaciones).match(/(\d{2})-(\d{2})-(\d{4})/); if (m) fin = ' Refuerzo hasta el ' + m[1] + '/' + m[2] + '/' + m[3] + ', con posibles prórrogas.'; }
  return '<section class="card" id="dest-card"><div class="sec-h"><div><p class="eyebrow">' + (fuera ? 'Estás trabajando' : 'Te han adjudicado') + '</p><h2 style="margin-top:4px">' + esc(d.centro || ('Oferta ' + d.n_puesto)) + '</h2><p class="hint">' + esc(d.poblacion || '') + (d.provincia ? ' · ' + esc(d.provincia) : '') + '</p></div><span class="pill ok">' + esc(TIPO_N[d.tipo] || d.tipo || '') + '</span></div>' +
    '<p style="margin-top:8px">' + esc(cuNombre(d.cuerpo)) + (d.grupo ? ' · grupo ' + d.grupo : '') + ' · Nº de puesto <span class="mono">' + esc(d.n_puesto) + '</span> · convocatoria ' + d.convocatoria + '/' + d.anio + (d.fecha ? ' (' + fmtD(d.fecha) + ')' : '') + '.' + esc(fin) + '</p>' +
    (fuera ? '<p class="hint" style="margin-top:8px">Has salido de la lista, como pasa siempre unas dos semanas después de una adjudicación. Cuando termines volverás a aparecer (si venías del grupo 3 o 4, normalmente en el grupo 2) y aquí volverás a ver tu puesto.</p>'
      : '<p class="hint" style="margin-top:8px">Unas dos semanas después de la adjudicación saldrás de la lista; entonces aquí verás «Estás trabajando» con este destino.</p>') +
    '<p class="hint" style="margin-top:6px">Sale del PDF oficial de puestos adjudicados. Solo lo ves tú.</p></section>';
}

/* ---- Sugerencias o averías (12_sugerencias.sql): el usuario escribe; el administrador lo ve en su buzón ---- */
var SUG_TIPO = { sugerencia: 'Sugerencia', averia: 'Avería', otro: 'Otro' };
var SUG_EST = { nueva: ['Nueva', 'warn'], leida: ['Leída', ''], resuelta: ['Resuelta', 'ok'] };
function sugDonde() {
  var ua = navigator.userAgent || '', so = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'otro';
  var nav = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'otro';
  return (typeof origen === 'function' ? origen() : 'web') + ' · ' + so + ' · ' + nav + ' · ' + innerWidth + 'x' + innerHeight;
}
function accSug(flash) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>Sugerencias o averías</h2><p class="hint">Cuéntanos qué mejorarías o qué no funciona. Lo lee el administrador de la web y te contestará aquí mismo.</p></div><button class="btn small" type="button" id="sg-back">← Mi puesto</button></div>' + msg(flash) +
    '<form class="form" id="sg-f" novalidate style="margin-top:12px"><div class="field"><label>¿Qué nos quieres contar?</label><div class="row" role="radiogroup" aria-label="Tipo de mensaje">' +
    [['sugerencia', 'Una sugerencia'], ['averia', 'Algo no funciona'], ['otro', 'Otra cosa']].map(function (x, i) { return '<label class="chip" style="text-transform:none;letter-spacing:normal;font-size:14px;color:var(--ink)"><input type="radio" name="sg-t" value="' + x[0] + '"' + (i === 0 ? ' checked' : '') + ' style="margin:0 4px 0 0">' + x[1] + '</label>'; }).join('') + '</div></div>' +
    '<div class="field"><label for="sg-txt">Mensaje</label><textarea class="input" id="sg-txt" rows="6" maxlength="3000" placeholder="Si es una avería, dinos qué estabas haciendo y qué ha pasado." style="resize:vertical;min-height:130px;font-family:inherit"></textarea></div>' +
    '<p class="hint">Junto al mensaje se envía tu correo y, para ayudar con las averías, desde dónde lo usas (' + esc(sugDonde()) + '). Nada más.</p>' +
    '<div id="f-msg"></div><button class="btn primary" type="submit">Enviar</button></form></section>' +
    '<section class="card"><h3>Mis mensajes</h3><div id="sg-list" style="margin-top:8px"><p class="hint">Cargando…</p></div></section>';
  $('#sg-back').addEventListener('click', function () { A.view = 'main'; accLoad(); });
  if (!ACC.enviarSugerencia) { $('#sg-list').innerHTML = '<p class="hint">Tu navegador tiene guardada una versión anterior de la web. Recarga la página (Ctrl+F5).</p>'; return; }
  submitForm($('#sg-f'), function () {
    var t = ($('input[name=sg-t]:checked') || {}).value || 'sugerencia', txt = $('#sg-txt').value.trim();
    if (txt.length < 5) throw new Error('Escribe un poco más.');
    return ACC.enviarSugerencia(t, txt, sugDonde()).then(function () { accSug({ ok: '¡Gracias! Mensaje enviado. Verás aquí la respuesta.' }); });
  });
  ACC.misSugerencias().then(function (l) {
    var box = $('#sg-list'); if (!box) return;
    box.innerHTML = l && l.length ? l.map(function (s) {
      var e = SUG_EST[s.estado] || [s.estado, ''];
      return '<div style="border-top:1px solid var(--line);padding:10px 0"><div class="row" style="justify-content:space-between"><b>' + SUG_TIPO[s.tipo] + '</b><span class="row"><span class="muted">' + fdt(s.creado, true) + '</span><span class="pill ' + e[1] + '">' + e[0] + '</span></span></div>' +
        '<p style="margin-top:6px;white-space:pre-wrap">' + esc(s.texto) + '</p>' + (s.respuesta ? '<div class="msg ok" style="margin-top:8px;white-space:pre-wrap"><b>Respuesta:</b> ' + esc(s.respuesta) + '</div>' : '') + '</div>';
    }).join('') : '<p class="hint">Aún no has enviado ningún mensaje.</p>';
  }, function () { var box = $('#sg-list'); if (box) box.innerHTML = '<p class="hint">No se han podido cargar tus mensajes.</p>'; });
}
var BZ = { est: 'pend' };
function accBuzon(flash) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>Sugerencias y averías</h2><p class="hint">Solo administradores. Lo que te envían los usuarios desde «Sugerencias o averías». La respuesta la ven en esa misma pantalla.</p></div><button class="btn small" type="button" id="bz-back">← Ajustes</button></div>' + msg(flash) +
    '<div class="row" role="group" aria-label="Filtro" style="margin-top:10px">' + [['pend', 'Pendientes'], ['nueva', 'Nuevas'], ['resuelta', 'Resueltas'], ['all', 'Todas']].map(function (x) { return '<button class="chip" type="button" data-bz="' + x[0] + '" aria-pressed="' + (BZ.est === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></section>' +
    '<section id="bz-out" style="display:grid;gap:14px"><div class="card empty" role="status">Cargando…</div></section>';
  $('#bz-back').addEventListener('click', function () { A.view = 'ajustes'; accLoad(); });
  $$('button[data-bz]', r).forEach(function (b) { b.addEventListener('click', function () { BZ.est = b.dataset.bz; accBuzon(); }); });
  if (!ACC.adminSugerencias) { $('#bz-out').innerHTML = '<div class="card"><p class="hint">Recarga la página (Ctrl+F5).</p></div>'; return; }
  ACC.adminSugerencias().then(function (l) {
    var out = $('#bz-out'); if (!out) return;
    var n = { nueva: 0, leida: 0, resuelta: 0 }; l.forEach(function (s) { n[s.estado]++; });
    l = l.filter(function (s) { return BZ.est === 'all' || (BZ.est === 'pend' ? s.estado !== 'resuelta' : s.estado === BZ.est); });
    out.innerHTML = '<p class="hint" style="margin:0 4px">' + n.nueva + ' nuevas · ' + n.leida + ' leídas · ' + n.resuelta + ' resueltas</p>' + (l.length ? l.map(function (s) {
      var e = SUG_EST[s.estado] || [s.estado, ''];
      return '<article class="card" data-id="' + s.id + '"><div class="sec-h"><div><b>' + SUG_TIPO[s.tipo] + '</b> · ' + esc(s.nombre ? bonito(s.nombre) : '—') + ' <span class="muted">' + esc(s.email || '(cuenta borrada)') + '</span><p class="hint">' + fdt(s.creado, true) + (s.donde ? ' · ' + esc(s.donde) : '') + '</p></div><span class="pill ' + e[1] + '">' + e[0] + '</span></div>' +
        '<p style="margin-top:8px;white-space:pre-wrap">' + esc(s.texto) + '</p>' +
        '<div class="field" style="margin-top:10px"><label for="bz-r' + s.id + '">Respuesta (la ve el usuario)</label><textarea class="input" id="bz-r' + s.id + '" rows="2" maxlength="3000" style="resize:vertical">' + esc(s.respuesta || '') + '</textarea></div>' +
        '<div class="row" style="margin-top:8px">' + (s.email ? '<a class="btn small" href="mailto:' + esc(s.email) + '?subject=' + encodeURIComponent('JusticiaCV: tu ' + SUG_TIPO[s.tipo].toLowerCase()) + '">Escribir por correo</a>' : '') +
        '<button class="btn small" type="button" data-bzs="leida">Guardar · leída</button><button class="btn small primary" type="button" data-bzs="resuelta">Guardar · resuelta</button>' + (s.estado !== 'nueva' ? '<button class="btn small" type="button" data-bzs="nueva">Marcar como nueva</button>' : '') + '<button class="btn small danger" type="button" data-bzs="borrar">Borrar</button></div></article>';
    }).join('') : '<div class="card empty">No hay mensajes con este filtro.</div>');
    $$('button[data-bzs]', out).forEach(function (b) {
      b.addEventListener('click', function () {
        var art = b.closest('[data-id]'), id = +art.dataset.id, est = b.dataset.bzs;
        if (est === 'borrar' && !confirmarBorrar(b)) return;
        b.disabled = true;
        ACC.adminSugerencia(id, est, est === 'borrar' ? null : $('#bz-r' + id).value).then(function () { accBuzon({ ok: est === 'borrar' ? 'Mensaje borrado.' : 'Guardado.' }); },
          function (e) { b.disabled = false; alertMsg(art, e); });
      });
    });
  }, function (e) { var out = $('#bz-out'); if (out) out.innerHTML = '<div class="card">' + msg({ err: 'No se han podido cargar: ' + ((e && e.message) || 'error') + '. ¿Has ejecutado 12_sugerencias.sql?' }) + '</div>'; });
}
function confirmarBorrar(b) { if (b.dataset.seguro) return true; b.dataset.seguro = '1'; b.textContent = '¿Seguro? Pulsa otra vez'; return false; }
function alertMsg(el, e) { var d = document.createElement('div'); d.innerHTML = msg({ err: (e && e.message) || 'Error' }); el.appendChild(d.firstChild); }

/* ---- Administración: usuarios (10_admin_usuarios.sql). Solo administradores; el servidor lo comprueba. ---- */
var US = { q: '', est: 'all', ord: 'alta', rows: null };
var US_ORI = { app_android: 'App Android', iphone_icono: 'Icono iPhone', web_instalada: 'Web instalada', web: 'Web' };
function usOri(v) { return v ? (US_ORI[v] || v) : '—'; }
var US_EST = { pagado: ['Pagado', 'ok'], gratis: ['Gratis / prueba', 'ok'], caducado: ['Caducado', 'warn'], sin_alta: ['Sin alta', ''] };
function fdt(ts, hora) { if (!ts) return '—'; var d = new Date(ts); return d.getDate() + ' ' + MES[d.getMonth()] + ' ' + d.getFullYear() + (hora ? ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : ''); }
function usAcceso(u) { return u.estado === 'pagado' ? 'hasta ' + fmtD(u.pagado_hasta) : u.estado === 'gratis' ? 'hasta ' + finDe(u.prueba_fin) : u.estado === 'caducado' ? (u.pagado_hasta ? 'pagó hasta ' + fmtD(u.pagado_hasta) : 'terminó ' + (u.prueba_fin ? finDe(u.prueba_fin) : '—')) : 'no confirmó su fila'; }
function usTg(u) {
  if (!US.tgOk) return '<span class="muted">—</span>';
  if (u.tg) return '<span class="pill ok">Activado</span><br><span class="muted">' + fdt(u.tg, true) + '</span>';
  return '<span class="pill">No</span>' + (u.tg_correo ? '<br><span class="muted">Correo enviado ' + fdt(u.tg_correo) + '</span>' : '');
}
function accUsuarios(flash) {
  var r = accRoot(); if (!r) return;
  r.innerHTML = '<section class="card"><div class="sec-h"><div><h2>Usuarios</h2><p class="hint">Solo administradores. Cuentas, accesos, pagos e invitaciones.</p></div><button class="btn small" type="button" id="us-back">← Ajustes</button></div>' + msg(flash) + '<div id="us-kpi"></div></section>' +
    '<section class="card"><div class="grid2" style="gap:12px"><div class="field"><label for="us-q">Buscar</label><input class="input" id="us-q" type="search" autocomplete="off" placeholder="Correo, nombre, población, código…" value="' + esc(US.q) + '"></div>' +
    '<div class="field"><label for="us-ord">Ordenar por</label><select class="input" id="us-ord">' + [['alta', 'Alta más reciente'], ['acceso', 'Último acceso'], ['inv', 'Más invitados'], ['nombre', 'Nombre']].map(function (x) { return '<option value="' + x[0] + '"' + (US.ord === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div></div>' +
    '<div class="field" style="margin-top:10px"><label>Mostrar</label><div class="row" role="group" aria-label="Filtro">' + [['all', 'Todos'], ['pagado', 'Pagados'], ['gratis', 'Gratis / prueba'], ['caducado', 'Caducados'], ['sin_alta', 'Sin alta'], ['invitados', 'Vienen invitados'], ['invitan', 'Han invitado'], ['app', 'Usan la app'], ['soloweb', 'Solo web'], ['tg', 'Con Telegram'], ['notg', 'Sin Telegram']].map(function (x) { return '<button class="chip" type="button" data-use="' + x[0] + '" aria-pressed="' + (US.est === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="row" style="margin-top:10px;justify-content:space-between"><span class="hint" id="us-n"></span><div class="row"><button class="btn small" type="button" id="us-csv">Descargar Excel (CSV)</button><button class="btn small" type="button" id="us-rel">Actualizar</button></div></div>' +
    '<div id="us-out"><div class="card empty" role="status">Cargando usuarios…</div></div></section>';
  $('#us-back').addEventListener('click', function () { A.view = 'ajustes'; accLoad(); });
  $('#us-q').addEventListener('input', debounce(function () { US.q = $('#us-q').value; usPinta(); }, 150));
  $('#us-ord').addEventListener('change', function (e) { US.ord = e.target.value; usPinta(); });
  $$('button[data-use]', r).forEach(function (b) { b.addEventListener('click', function () { US.est = b.dataset.use; $$('button[data-use]', r).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); usPinta(); }); });
  $('#us-rel').addEventListener('click', function () { US.rows = null; accUsuarios(); });
  $('#us-csv').addEventListener('click', usCsv);
  if (!ACC.adminUsuarios) { $('#us-out').innerHTML = '<p class="hint">Tu navegador tiene guardada una versión anterior de la web. Recarga la página (Ctrl+F5).</p>'; return; }
  (US.rows ? Promise.resolve(US.rows) : Promise.all([ACC.adminUsuarios(), ACC.adminTelegram ? ACC.adminTelegram().catch(function () { return null; }) : null]).then(function (r) {
    var rows = r[0] || [], tg = {}; US.tgOk = !!r[1];
    (r[1] || []).forEach(function (t) { tg[(t.email || '').toLowerCase()] = t; });
    rows.forEach(function (u) { var t = tg[(u.email || '').toLowerCase()]; u.tg = t && t.conectado ? t.conectado : null; u.tg_correo = t ? t.correo_enviado : null; });
    return rows;
  })).then(function (rows) { US.rows = rows || []; usPinta(); },
    function (e) { $('#us-out').innerHTML = msg({ err: 'No se han podido cargar los usuarios: ' + ((e && e.message) || 'error') + '. ¿Has ejecutado 10_admin_usuarios.sql en Supabase?' }); });
}
function usFiltrados() {
  var q = norm(US.q).split(/\s+/).filter(Boolean);
  var l = (US.rows || []).filter(function (u) {
    if (US.est === 'invitados' ? !u.invitado_por : US.est === 'invitan' ? !u.apuntados : US.est === 'app' ? !u.usa_app : US.est === 'soloweb' ? (u.usa_app || !u.ultimo_origen) : US.est === 'tg' ? !u.tg : US.est === 'notg' ? (u.tg || u.estado === 'sin_alta') : US.est !== 'all' && u.estado !== US.est) return false;
    var t = norm([u.email, u.nombre, u.poblacion, u.cuerpos, u.codigo, u.invitado_por, u.enlace_origen, usOri(u.origen_alta), usOri(u.ultimo_origen)].join(' '));
    for (var i = 0; i < q.length; i++) if (t.indexOf(q[i]) < 0) return false;
    return true;
  });
  var k = { alta: function (u) { return -new Date(u.alta || 0); }, acceso: function (u) { return -new Date(u.ultimo_acceso || 0); }, inv: function (u) { return -(u.apuntados * 1000 + u.pagados); } }[US.ord];
  return l.sort(k ? function (a, b) { return k(a) - k(b); } : function (a, b) { return (a.nombre || a.email || '').localeCompare(b.nombre || b.email || '', 'es'); });
}
function usPinta() {
  var all = US.rows || [], out = $('#us-out'); if (!out) return;
  var c = function (f) { return all.filter(f).length; };
  var hoy = new Date(); hoy.setHours(0, 0, 0, 0); var sem = new Date(hoy.getTime() - 6 * 86400000);
  $('#us-kpi').innerHTML = '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(118px,1fr))">' + [
    [all.length, 'cuentas'], [c(function (u) { return u.estado !== 'sin_alta'; }), 'con alta (fila confirmada)'], [c(function (u) { return u.estado === 'pagado'; }), 'han pagado'],
    [c(function (u) { return u.estado === 'gratis'; }), 'gratis / prueba'], [c(function (u) { return u.estado === 'caducado'; }), 'caducados'],
    [c(function (u) { return new Date(u.alta) >= sem; }), 'altas en 7 días'], [c(function (u) { return u.invitado_por; }), 'vienen invitados'],
    [c(function (u) { return u.apuntados > 0; }), 'han invitado'], [c(function (u) { return u.avisos > 0; }), 'con avisos activados'], [c(function (u) { return u.tg; }), 'Telegram activado'], [c(function (u) { return u.usa_app; }), 'han usado la app'], [c(function (u) { return u.ultimo_origen && !u.usa_app; }), 'solo por la web']
  ].map(function (x) { return '<div class="kpi"><b class="num">' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>';
  var l = usFiltrados();
  $('#us-n').textContent = l.length + (l.length === 1 ? ' cuenta' : ' cuentas');
  if (!l.length) { out.innerHTML = '<div class="card empty">No hay cuentas con este filtro.</div>'; return; }
  out.innerHTML = '<div class="tbl-wrap" style="max-height:70vh"><table class="t us"><thead><tr><th>Persona</th><th>Población</th><th>Cuerpos</th><th>Alta</th><th>Último acceso</th><th>Acceso</th><th>Invitado por</th><th>Ha invitado</th><th>Avisos</th><th>Telegram</th><th>Entra desde</th></tr></thead><tbody>' +
    l.map(function (u) {
      var e = US_EST[u.estado] || [u.estado, ''];
      return '<tr><td><b>' + esc(u.nombre ? bonito(u.nombre) : '—') + '</b><br><span class="muted">' + esc(u.email || '') + '</span></td>' +
        '<td>' + esc(u.poblacion || '—') + '</td><td>' + esc(u.cuerpos || '—') + '</td>' +
        '<td class="num">' + fdt(u.alta) + '</td><td class="num">' + fdt(u.ultimo_acceso, true) + '</td>' +
        '<td><span class="pill ' + e[1] + '">' + e[0] + '</span><br><span class="muted">' + esc(usAcceso(u)) + '</span></td>' +
        '<td>' + (u.invitado_por ? esc(u.invitado_por) : '—') + '</td>' +
        '<td>' + (u.apuntados ? '<b class="num">' + u.apuntados + '</b> apuntados · <b class="num">' + u.pagados + '</b> pagados' + (u.premios ? '<br><span class="pill ok">' + u.premios + (u.premios === 1 ? ' año gratis' : ' años gratis') + '</span>' : '') : '—') + (u.codigo ? '<br><span class="muted mono">' + esc(u.codigo) + '</span>' : '') + '</td>' +
        '<td class="num">' + (u.avisos ? u.avisos : '—') + '</td>' +
        '<td>' + usTg(u) + '</td>' +
        '<td>' + (u.ultimo_origen ? '<span class="pill' + (u.usa_app ? ' ok' : '') + '">' + usOri(u.ultimo_origen) + '</span><br><span class="muted">' + fdt(u.ultimo_origen_el, true) + '</span>' : '—') +
          (u.origen_alta ? '<br><span class="muted">Alta: ' + usOri(u.origen_alta) + '</span>' : '') + (u.usa_app && u.ultimo_origen && u.ultimo_origen.indexOf('app') < 0 && u.ultimo_origen !== 'iphone_icono' ? '<br><span class="muted">Ha usado la app</span>' : '') +
          (u.enlace_origen ? '<br><span class="muted">Enlace: ' + esc(u.enlace_origen) + '</span>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function usCsv() {
  var l = usFiltrados(); if (!l.length) return;
  var cab = ['Correo', 'Nombre', 'Población', 'Cuerpos', 'Alta', 'Último acceso', 'Estado', 'Prueba hasta', 'Pagado hasta', 'Código', 'Invitado por', 'Apuntados con su enlace', 'Han pagado', 'Años gratis', 'Dispositivos con avisos', 'Telegram activado', 'Correo Telegram enviado', 'Alta desde', 'Último uso desde', 'Último uso', 'Ha usado la app', 'Enlace de origen'];
  var q = function (v) { v = v == null ? '' : String(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var f = function (ts) { return ts ? new Date(ts).toLocaleString('es-ES') : ''; };
  var txt = '﻿' + [cab].concat(l.map(function (u) { return [u.email, u.nombre, u.poblacion, u.cuerpos, f(u.alta), f(u.ultimo_acceso), (US_EST[u.estado] || [u.estado])[0], f(u.prueba_fin), u.pagado_hasta || '', u.codigo, u.invitado_por, u.apuntados, u.pagados, u.premios, u.avisos, u.tg ? f(u.tg) : 'no', f(u.tg_correo), usOri(u.origen_alta), usOri(u.ultimo_origen), f(u.ultimo_origen_el), u.usa_app ? 'sí' : 'no', u.enlace_origen || '']; })).map(function (r) { return r.map(q).join(';'); }).join('\r\n');
  var a = document.createElement('a'), url = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = 'justiciacv_usuarios_' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
}

/* ---- Invitar a compañeros (09_invitar.sql): 3 que pagan = tu año gratis; ellos, 7 días más de prueba ---- */
var GO_INV = false;
var INV_TXT = 'Mira tu puesto en la bolsa de Justicia, las ofertas cerca de ti y los avisos de cada semana en JusticiaCV. ' + (new Date() < GRATIS_FIN ? 'Es gratis todo 2026:' : 'Con mi enlace tienes 7 días más gratis:');
function invCard() {
  return '<section class="card" id="inv-card"><div class="sec-h"><h3>Invita a tus compañeros</h3><span class="pill" id="inv-pill" hidden></span></div>' +
    '<p style="margin-top:8px">Si <b>3 compañeros</b> pagan su año con tu enlace, <b>tu año te sale gratis</b>. ' + (new Date() < GRATIS_FIN ? 'Ahora es <b>gratis para todos todo 2026</b>; desde el 1 de enero, con tu enlace ellos tendrán 7 días más de prueba.' : 'Y ellos tienen <b>7 días más de prueba</b>.') + '</p>' +
    '<div id="inv-body" style="margin-top:12px"><p class="hint">Cargando tu enlace…</p></div></section>';
}
function irInv() {
  var card = $('#inv-card');
  if (!card) { GO_INV = true; goCuenta('main'); return; }
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { card.style.animation = 'none'; void card.offsetWidth; card.style.animation = 'nemflash 1.6s ease-out 1'; }
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function invUrl(c) { return location.origin + location.pathname + '?inv=' + c; }
function invCopiar(txt, inp, ok) {
  var viejo = function () { try { inp.select(); inp.setSelectionRange(0, 999); if (document.execCommand('copy')) ok(); } catch (e) {} };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, viejo); else viejo();
}
function bindInv() {
  var box = $('#inv-body'), go = GO_INV; GO_INV = false;
  if (go) { var card = $('#inv-card'); if (card) { if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) card.style.animation = 'nemflash 1.6s ease-out 1'; setTimeout(function () { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); } }
  if (!box || !ACC) return;
  if (!ACC.miInvitacion) { box.innerHTML = '<p class="hint">Tu navegador tiene guardada una versión anterior de la web.</p><div class="row" style="margin-top:8px"><button class="btn small primary" type="button" id="inv-rel">Recargar la página</button></div>'; $('#inv-rel').addEventListener('click', function () { location.reload(); }); return; }
  ACC.miInvitacion().then(function (x) {
    if (!x || !x.codigo) throw new Error('sin código');
    if (!box.isConnected) return;
    var url = invUrl(x.codigo), resto = x.pagados % 3, falta = 3 - resto;
    var pill = $('#inv-pill'); if (pill) { pill.hidden = false; pill.className = 'pill' + (resto || x.premios ? ' ok' : ''); pill.textContent = resto + ' de 3 han pagado'; }
    var wa = 'https://wa.me/?text=' + encodeURIComponent(INV_TXT + ' ' + url);
    var tg = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(INV_TXT);
    box.innerHTML =
      '<div class="row">' +
        '<a class="btn primary" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>' +
        '<a class="btn" href="' + esc(tg) + '" target="_blank" rel="noopener noreferrer">Enviar por Telegram</a>' +
        '<button class="btn" type="button" id="inv-copy">Copiar enlace</button>' +
        (navigator.share ? '<button class="btn" type="button" id="inv-share">Otras apps…</button>' : '') +
      '</div>' +
      '<div class="row" style="margin-top:10px"><input class="input" id="inv-url" type="text" readonly value="' + esc(url) + '" aria-label="Tu enlace de invitación" style="max-width:360px"><span class="muted">Tu código: <b class="num">' + esc(x.codigo) + '</b></span></div>' +
      '<div id="inv-msg" style="margin-top:8px"></div>' +
      '<p style="margin-top:10px">Se han apuntado con tu enlace: <b class="num">' + x.apuntados + '</b> · Han pagado: <b class="num">' + x.pagados + '</b>' + (x.premios ? ' · Años gratis conseguidos: <b class="num">' + x.premios + '</b>' : '') + '</p>' +
      '<p class="hint" style="margin-top:4px">' + (x.premios ? '¡Ya tienes tu año gratis en la cuenta! ' : '') + 'Te ' + (falta === 1 ? 'falta 1 compañero' : 'faltan ' + falta + ' compañeros') + ' para ' + (x.premios ? 'otro año gratis.' : 'tu año gratis.') +
        (new Date() < GRATIS_FIN ? ' El pago de 2027 se abrirá a final de año: quien se apunte ahora con tu enlace cuenta cuando pague.' : '') + '</p>' +
      (x.puede_usar_codigo ? '<details style="margin-top:12px"><summary>¿Te ha invitado alguien? Escribe su código</summary><div class="row" style="margin-top:8px"><input class="input" id="inv-cod" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="6 letras o números" aria-label="Código de quien te invita" style="max-width:190px;text-transform:uppercase"><button class="btn small" type="button" id="inv-usar">Usar código</button></div><p class="hint" style="margin-top:6px">Una sola vez y antes de pagar. Tendrás 7 días más de prueba.</p></details>' : '') +
      '<details style="margin-top:10px"><summary class="muted">Condiciones</summary><p class="hint" style="margin-top:6px">Cuentan los compañeros que crean su cuenta con tu enlace (o escriben tu código antes de pagar) y después pagan su año. Por cada 3 que pagan, un año gratis para ti: si aún no has pagado el año en curso, no lo pagas; si ya lo has pagado, te regalamos el siguiente. No vale tu propio código. Solo ves cuántos se apuntan y pagan, nunca quiénes.</p></details>';
    var inp = $('#inv-url'), m = $('#inv-msg');
    inp.addEventListener('focus', function () { inp.select(); });
    $('#inv-copy').addEventListener('click', function () { invCopiar(url, inp, function () { m.innerHTML = msg({ ok: 'Enlace copiado. Pégalo donde quieras.' }); }); });
    var sh = $('#inv-share'); if (sh) sh.addEventListener('click', function () { navigator.share({ title: 'JusticiaCV', text: INV_TXT, url: url })['catch'](function () {}); });
    var us = $('#inv-usar');
    if (us) us.addEventListener('click', function () {
      var c = ($('#inv-cod').value || '').replace(/\s/g, '').toUpperCase();
      if (!INV_RE.test(c)) { m.innerHTML = msg({ err: 'El código tiene 6 letras o números.' }); return; }
      us.disabled = true;
      ACC.usarInvitacion(c).then(function () { accLoad({ ok: 'Invitación aplicada: tienes 7 días más de prueba.' }); },
        function (e) { us.disabled = false; m.innerHTML = msg({ err: (e && e.message) || 'No se ha podido usar el código.' }); });
    });
  })['catch'](function () { if (box.isConnected) box.innerHTML = '<p class="hint">No se ha podido cargar tu enlace de invitación. Vuelve a intentarlo más tarde.</p>'; });
}

/* ---- Avisos personales por Telegram (15_telegram.sql): enlace t.me/justiciacv_avisos_bot?start=CODIGO ---- */
var TG_BOT = 'justiciacv_avisos_bot';
function initTgPersonal(box) {
  if (!box || !ACC || !ACC.miTelegram) { if (box) box.remove(); return; }
  var pinta = function (t, flash) {
    if (!box.isConnected) return;
    var url = t && t.token ? 'https://t.me/' + TG_BOT + '?start=' + t.token : '';
    box.innerHTML = '<div class="sec-h"><div><p class="eyebrow">Telegram</p><h3 style="margin-top:4px">Tus avisos personales en Telegram</h3></div>' +
      (t && t.conectado ? '<span class="pill ok">Activados</span>' : '<span class="pill">Desactivados</span>') + '</div>' + msg(flash) +
      '<p class="hint" style="margin-top:6px">📋 <b>Los viernes</b>: cuántas ofertas hay de tu cuerpo y cuál te queda más cerca de casa. 📊 <b>Los martes</b>: tu puesto, cuánta gente tienes delante y hasta dónde llegó tu grupo.</p>' +
      (t && t.conectado
        ? '<div class="row" style="margin-top:10px"><a class="btn small" href="https://t.me/' + TG_BOT + '" target="_blank" rel="noopener noreferrer">Abrir el chat ↗</a><button class="btn small" type="button" id="tgp-off">Desactivar</button></div>'
        : '<div class="row" style="margin-top:10px"><a class="btn primary" id="tgp-on" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + TG_ICO + 'Activar en Telegram</a><button class="btn small" type="button" id="tgp-chk">Ya lo he activado</button></div>' +
          '<p class="hint" style="margin-top:6px">Se abrirá Telegram: solo tienes que pulsar <b>«Iniciar»</b>. Este enlace es solo tuyo: no lo compartas.</p>');
    var off = $('#tgp-off', box), chk = $('#tgp-chk', box);
    if (off) off.addEventListener('click', function () { off.disabled = true; ACC.quitarMiTelegram().then(function () { return ACC.miTelegram(); }).then(function (x) { pinta(x && x[0], { ok: 'Avisos de Telegram desactivados.' }); }); });
    if (chk) chk.addEventListener('click', function () { chk.disabled = true; ACC.miTelegram().then(function (x) { x = x && x[0]; pinta(x, x && x.conectado ? { ok: '¡Conectado! Ya te llegarán los avisos.' } : { err: 'Todavía no aparece. Abre el enlace y pulsa «Iniciar» en Telegram.' }); }); });
  };
  box.innerHTML = '<p class="hint">Cargando…</p>';
  ACC.miTelegram().then(function (x) { pinta(x && x[0]); }, function () { box.remove(); });
}

/* ---- Avisos (Web Push) ---- */
var VAPID_PUBLIC = 'BAO1_DVN1NDl4T8yerLBlxq5eZK0glyG0O0XZn5RC1cOAf0btGzCELLDUZYiicp_8A1j4T_ZvDc71US2UKGVGfk';
function b64u2u8(t) { var p = '='.repeat((4 - t.length % 4) % 4), b = atob((t + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
function pushSoportado() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
function esIos() { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !(window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)); }
function pushActual() {
  if (!pushSoportado()) return Promise.resolve(null);
  return navigator.serviceWorker.getRegistration().then(function (reg) { return reg ? reg.pushManager.getSubscription() : null; })['catch'](function () { return null; });
}
function initAlertas() {
  var box = $('#alerts-card'); if (!box || !ACC) return;
  var al = { nuevas_ofertas: true, cerca_del_corte: true, resumen_martes: false }, sub = null, nota = '';
  function pinta() {
    var perm = pushSoportado() ? Notification.permission : 'unsupported';
    var pill = sub ? '<span class="pill ok">Activados en este dispositivo</span>' : perm === 'denied' ? '<span class="pill warn">Bloqueados en el navegador</span>' : perm === 'unsupported' ? '<span class="pill">No disponible aquí</span>' : '<span class="pill">Desactivados</span>';
    var ayuda = perm === 'unsupported' ? (esIos() ? 'En iPhone y iPad los avisos solo funcionan si añades la web a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y la abres desde ahí.' : 'Este navegador no permite avisos. Prueba con Chrome o con la app de Android.') : perm === 'denied' ? 'Has bloqueado los avisos de esta web. Para activarlos, permite las notificaciones en los ajustes del navegador o de la app y vuelve aquí.' : '';
    box.innerHTML = '<div class="sec-h"><h3>Avisos</h3>' + pill + '</div><p class="hint">Te avisamos en este dispositivo para que no tengas que entrar cada semana. Sin correos ni publicidad.</p>' +
      (ayuda ? '<p class="hint" style="margin-top:6px">' + esc(ayuda) + '</p>' : '') +
      '<div class="row" style="margin:10px 0">' + (perm === 'unsupported' || perm === 'denied' ? '' : sub ? '<button class="btn small" type="button" id="al-test">Probar aviso</button><button class="btn small" type="button" id="al-off">Desactivar en este dispositivo</button>' : '<button class="btn primary" type="button" id="al-on">Activar avisos en este dispositivo</button>') + '</div>' +
      '<label class="alrt"><input type="checkbox" id="al-n"' + (al.nuevas_ofertas ? ' checked' : '') + '> Ofertas nuevas cerca de mí o en mis zonas, cuando se publica el listado del viernes.</label>' +
      '<label class="alrt"><input type="checkbox" id="al-c"' + (al.cerca_del_corte ? ' checked' : '') + '> Aviso cuando el último adjudicado se acerque a mi puesto, y si me adjudican.</label>' +
      '<label class="alrt"><input type="checkbox" id="al-r"' + (al.resumen_martes ? ' checked' : '') + '> Resumen del martes con las adjudicaciones de mi grupo y mi puesto.</label>' +
      '<div id="al-msg" style="margin-top:8px">' + nota + '</div>' +
      '<p class="hint" style="margin-top:10px">¿Prefieres Telegram? Únete al <a href="' + TELEGRAM_URL + '" target="_blank" rel="noopener noreferrer">canal de JusticiaCV</a>: avisa de cada listado provisional y de cada adjudicación.</p>';
    [['al-n', 'nuevas_ofertas'], ['al-c', 'cerca_del_corte'], ['al-r', 'resumen_martes']].forEach(function (x) {
      var el = $('#' + x[0], box); if (!el) return;
      el.addEventListener('change', function () {
        al[x[1]] = el.checked; nota = '';
        ACC.setAlertas(al).then(function () { $('#al-msg', box).innerHTML = msg({ ok: 'Guardado.' }); }, function (e) { $('#al-msg', box).innerHTML = msg({ err: e.message || 'No se pudo guardar.' }); });
      });
    });
    var on = $('#al-on', box), off = $('#al-off', box), tst = $('#al-test', box);
    if (on) on.addEventListener('click', function () {
      on.disabled = true; on.textContent = 'Activando…';
      Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('No has dado permiso para las notificaciones.');
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u2u8(VAPID_PUBLIC) }); });
      }).then(function (s) {
        var j = s.toJSON(); sub = s;
        return ACC.pushRegistrar(j.endpoint, j.keys.p256dh, j.keys.auth).then(function () { return ACC.setAlertas(al); });
      }).then(function () { nota = msg({ ok: 'Avisos activados en este dispositivo.' }); pinta(); }, function (e) {
        sub = null; nota = msg({ err: e.message || 'No se pudieron activar los avisos.' }); pinta();
      });
    });
    if (off) off.addEventListener('click', function () {
      off.disabled = true; var ep = sub && sub.endpoint;
      Promise.resolve(ep ? ACC.pushQuitar(ep)['catch'](function () {}) : null).then(function () { return sub ? sub.unsubscribe()['catch'](function () {}) : null; }).then(function () { sub = null; nota = msg({ ok: 'Avisos desactivados en este dispositivo.' }); pinta(); });
    });
    if (tst) tst.addEventListener('click', function () {
      navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification('JusticiaCV', { body: 'Así te llegarán los avisos.', icon: 'icons/icon-192.png', tag: 'jcv-prueba' }); })
        .then(function () { $('#al-msg', box).innerHTML = msg({ ok: 'Aviso de prueba enviado.' }); }, function () { $('#al-msg', box).innerHTML = msg({ err: 'No se pudo mostrar el aviso de prueba.' }); });
    });
  }
  pinta();
  Promise.all([ACC.alertas()['catch'](function () { return al; }), pushActual()]).then(function (r) { al = r[0]; sub = r[1]; pinta(); });
}
function histChart(host, rows) {
  if (!host) return;
  if (rows.length < 2) { host.innerHTML = '<p class="hint">Todavía hay pocos listados con tu fila. Con cada semana nueva se irá dibujando aquí.</p>'; return; }
  var col = { no_pide: 'var(--c-none)', pide_sin_plaza: 'var(--c-vac)', adjudicada: 'var(--c-ref)', adjudicada_otro_cuerpo: 'var(--c-ref)' };
  function draw() {
    if (!host.isConnected) return;
    var Wd = Math.max(260, host.clientWidth), H = 220, m = { l: 44, r: 10, t: 12, b: 26 }, iw = Wd - m.l - m.r, ih = H - m.t - m.b;
    var top = Math.max(10, Math.max.apply(null, rows.map(function (x) { return x.posicion_en_grupo; }))), nm = nice(top), n = rows.length, st = iw / n;
    var y = function (v) { return m.t + ih - (v / nm.m) * ih; }, xs = function (i) { return m.l + st * i + st / 2; };
    var s = '<svg viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="Tu puesto dentro del grupo en cada listado">';
    for (var v = 0; v <= nm.m; v += nm.t) s += '<line x1="' + m.l + '" x2="' + (Wd - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    s += '<polyline fill="none" stroke="var(--c-none)" stroke-width="2" points="' + rows.map(function (x, i) { return xs(i).toFixed(1) + ',' + y(x.posicion_en_grupo).toFixed(1); }).join(' ') + '"/>';
    rows.forEach(function (x, i) {
      var lb = ((n - 1 - i) % Math.ceil(n / 8) === 0) ? x.convocatoria : '';
      if (lb !== '') s += '<text x="' + xs(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + lb + '</text>';
      s += '<circle cx="' + xs(i).toFixed(1) + '" cy="' + y(x.posicion_en_grupo).toFixed(1) + '" r="5" style="fill:' + (col[x.estado] || 'var(--c-none)') + '" stroke="var(--surface)" stroke-width="2"/>';
      s += '<rect class="hit" data-i="' + i + '" x="' + (m.l + st * i).toFixed(1) + '" y="' + m.t + '" width="' + st.toFixed(1) + '" height="' + ih + '" fill="transparent"/>';
    });
    host.innerHTML = s + '</svg>';
    $$('.hit', host).forEach(function (el) {
      var x = rows[+el.dataset.i], go = function (e) { showTip('<b>Conv. ' + x.convocatoria + '/2026</b>' + tipRows([['Grupo', x.grupo], ['Puesto en el grupo', x.posicion_en_grupo], ['Estado', esc(ESTADO[x.estado] || x.estado)]]), e.clientX, e.clientY); };
      el.addEventListener('pointermove', go); el.addEventListener('pointerdown', go); el.addEventListener('pointerleave', hideTip);
    });
  }
  draw(); redraws.push(draw);
}

/* ---- Datos ---- */
function viewDatos() {
  var tot = weeks.reduce(function (s, w) { return s + w.of; }, 0), cubW = weeks.filter(function (w) { return w.adjPdf || w.adj != null; });
  var totAdj = cubW.reduce(function (s, w) { return s + w.adj; }, 0), totOfC = cubW.reduce(function (s, w) { return s + w.of; }, 0);
  var vac = weeks.reduce(function (s, w) { return s + w.v; }, 0), sus = weeks.reduce(function (s, w) { return s + w.s; }, 0), ref = weeks.reduce(function (s, w) { return s + w.r; }, 0);
  var cuCnt = [0, 0, 0, 0, 0, 0, 0]; offers.forEach(function (o) { cuCnt[o.cu]++; });
  var provCnt = { Alicante: 0, Castellón: 0, Valencia: 0 }; offers.forEach(function (o) { if (provCnt[o.prov] != null) provCnt[o.prov]++; });
  var hb = function (name, v, max, color, extra) { return '<div class="hbar"><span>' + name + '</span><div class="tr"><i style="width:' + Math.max(0, 100 * v / max) + '%;background:' + color + '"></i></div><b class="num">' + extra + '</b></div>'; };
  var sinPdf = weeks.filter(function (w) { return w.adj != null; });
  return '<section class="card"><h2>Los datos de la bolsa</h2><p class="hint">Convocatorias 1 a ' + last.c + '/2026 (14 ene a ' + fmtD(last.f) + '). Todo sale de los PDF oficiales y está agregado: no hay nombres ni DNI.</p>' +
    '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))"><div class="kpi"><b class="num">' + tot.toLocaleString('es-ES') + '</b><span>ofertas publicadas</span></div><div class="kpi"><b class="num">' + pct(totAdj, totOfC) + ' %</b><span>cubiertas (semanas con adjudicación)</span></div><div class="kpi"><b class="num">' + Math.round(tot / weeks.length) + '</b><span>ofertas por semana de media</span></div><div class="kpi"><b class="num">' + pct(sus, tot) + ' %</b><span>son sustituciones</span></div></div></section>' +
    '<section class="card"><h3>Ofertas por semana y tipo</h3><p class="hint">Cada barra es una convocatoria. Toca o pasa el ratón para ver el detalle.</p><div class="chart" id="ch1" style="margin-top:10px"></div>' + legend(TIP.map(function (t) { return { n: t.n, c: t.v }; })) +
    tableToggle('tbl1', ['Conv.', 'Fecha', 'Vacantes', 'Sustituciones', 'Refuerzos', 'Total'], weeks.map(function (w) { return [w.c + '/2026', fmtD(w.f), w.v, w.s, w.r, w.of]; })) + '</section>' +
    '<section class="card"><h3>Ofertas cubiertas y sin cubrir</h3><p class="hint">Sin cubrir son las ofertas que no acabaron adjudicadas. Se disparan entre las semanas 16 y 21 y casi desaparecen desde la 22, cuando las listas crecieron. Faltan las semanas 1 a 3, y en la 19 solo se conoce el total del listado completo.</p><div class="chart" id="ch2" style="margin-top:10px"></div>' + legend([{ n: 'Adjudicadas', c: '--brand' }, { n: 'Sin cubrir', c: '--c-none' }]) +
    tableToggle('tbl2', ['Conv.', 'Ofertas', 'Adjudicadas', 'Sin cubrir'], sinPdf.map(function (w) { return [w.c + '/2026', w.of, w.adj, w.of - w.adj]; })) + '</section>' +
    '<section class="grid2"><div class="card"><h3>Personas que piden ofertas cada semana</h3><p class="hint">Personas de las listas que han enviado peticiones esa semana, hayan conseguido plaza o no. El salto de la semana 22 coincide con el crecimiento de las listas.</p><div class="chart" id="ch3" style="margin-top:10px"></div>' +
    tableToggle('tbl3', ['Conv.', 'Filas en las listas', 'Piden ofertas'], weeks.filter(function (w) { return w.part != null; }).map(function (w) { return [w.c + '/2026', w.filas, w.part]; })) + '</div>' +
    '<div class="card"><h3>Qué pasa después de una adjudicación</h3><p class="hint">De ' + STATS.casos + ' adjudicaciones seguidas (convocatorias 18 a 34), ' + STATS.salen + ' salen de las listas a las dos semanas. Estos son los que vuelven a aparecer después.</p><div style="margin-top:10px">' +
    STATS.tipos.map(function (t) { return hb('<i class="dot d-' + TIP[t.i].cls + '" style="margin-right:6px"></i>' + TIP[t.i].n, t.v, t.n, 'var(' + TIP[t.i].v + ')', pct(t.v, t.n) + ' %'); }).join('') + '</div>' +
    '<p class="hint" style="margin-top:6px">Vuelven, por tipo de plaza que tomaron. Los refuerzos aún siguen vigentes, así que todavía no han vuelto.</p>' +
    '<p style="margin-top:10px"><b>' + STATS.g34aG2 + ' de ' + STATS.g34 + '</b> personas que venían del grupo 3 o 4 reaparecen en el <b>grupo 2</b>, el de interinos.</p></div></section>' +
    '<section class="card"><h3>¿Por qué piden ofertas tan pocas personas?</h3>' +
    '<p style="margin-top:6px">En 15 semanas (de la 22 a la 36), solo ha pedido alguna oferta el <b>' + pct(STATS.pidenAlguna, STATS.personas) + ' %</b> de las personas de las listas (' + STATS.pidenAlguna + ' de ' + STATS.personas.toLocaleString('es-ES') + '). ' + STATS.regulares + ' lo hicieron en 8 semanas o más: cada semana piden casi siempre las mismas personas.</p>' +
    '<h3 style="font-size:15px;margin-top:16px">Ofertas de Tramitación que quedaron sin cubrir</h3><p class="hint">Semanas 16 a 21 (sin la 19), cuando pedían ofertas pocas personas: entre 9 y 37 por semana. Poblaciones con 5 ofertas o más.</p><div style="margin-top:8px">' +
    (function () {
      var t = {}; offers.forEach(function (o) { if (o.cu !== 0 || [16, 17, 18, 20, 21].indexOf(o.c) < 0) return; var z = t[o.pob] || (t[o.pob] = { n: 0, u: 0 }); z.n++; if (o.a === 0) z.u++; });
      return Object.keys(t).filter(function (k) { return t[k].n >= 5; }).sort(function (a, b) { return t[b].u / t[b].n - t[a].u / t[a].n; }).map(function (k) { return hb(esc(k), t[k].u, t[k].n, 'var(--c-sus)', t[k].u + '/' + t[k].n); }).join('');
    })() + '</div>' +
    '<p style="margin-top:12px">Quedaron sin cubrir sobre todo las poblaciones alejadas de las grandes ciudades. Desde la semana 22 piden ofertas más personas y casi todo se cubre, también lo lejano. Parece que mucha gente solo pide ofertas cerca de donde vive, aunque el listado no dice dónde vive cada persona.</p>' +
    '<p class="hint" style="margin-top:6px">Los datos no permiten saber cuántas personas ya trabajan en otro sitio, no tienen interés o no tienen certificado digital. Tampoco explican por qué subió tanto la participación en la semana 22.</p></section>' +
    '<section class="grid2"><div class="card"><h3>Ofertas por cuerpo</h3><div style="margin-top:8px">' + [0, 1, 2, 3].map(function (i) { return hb(CUN[i], cuCnt[i], Math.max.apply(null, cuCnt), 'var(--brand)', cuCnt[i]); }).join('') + '</div></div>' +
    '<div class="card"><h3>Ofertas por provincia</h3><div style="margin-top:8px">' + PROVS.map(function (p) { return hb(p, provCnt[p], Math.max(provCnt.Alicante, provCnt.Castellón, provCnt.Valencia), 'var(--brand)', provCnt[p]); }).join('') + '</div>' + (function () { var n = offers.filter(function (o) { return o.prov === 'Sin provincia'; }).length; return n ? '<p class="hint" style="margin-top:6px">' + (n === 1 ? 'La provincia de 1 oferta no se ha podido determinar.' : 'La provincia de ' + n + ' ofertas no se ha podido determinar.') + '</p>' : ''; })() + '</div></section>';
}
function afterDatos() {
  var v = $('#view');
  stackChart($('#ch1'), { data: weeks, label: 'Ofertas por semana y tipo', series: [{ c: '--c-vac', v: function (w) { return w.v; } }, { c: '--c-sus', v: function (w) { return w.s; } }, { c: '--c-ref', v: function (w) { return w.r; } }], xl: function (i, w) { return (w.c === 1 || w.c % 5 === 0) ? w.c : ''; }, tip: function (w) { return '<b>Conv. ' + w.c + '/2026</b><div>' + fmtD(w.f) + '</div>' + tipRows([['Vacantes', w.v], ['Sustituciones', w.s], ['Refuerzos', w.r], ['Total', w.of]]); } });
  var sd = weeks.filter(function (w) { return w.adj != null; });
  stackChart($('#ch2'), { data: sd, label: 'Ofertas adjudicadas y sin cubrir por semana', series: [{ c: '--brand', v: function (w) { return w.adj; } }, { c: '--c-none', v: function (w) { return Math.max(0, w.of - w.adj); } }], xl: function (i, w) { return (w.c % 5 === 0) ? w.c : ''; }, tip: function (w) { return '<b>Conv. ' + w.c + '/2026</b><div>' + fmtD(w.f) + '</div>' + tipRows([['Adjudicadas', w.adj], ['Sin cubrir', Math.max(0, w.of - w.adj)], ['Ofertas', w.of]]); } });
  var pd = weeks.filter(function (w) { return w.part != null; });
  stackChart($('#ch3'), { data: pd, label: 'Personas que piden ofertas por semana', series: [{ c: '--brand', v: function (w) { return w.part; } }], xl: function (i, w) { return (w.c % 3 === 0) ? w.c : ''; }, tip: function (w) { return '<b>Conv. ' + w.c + '/2026</b>' + tipRows([['Piden ofertas', w.part], ['Filas en las listas', w.filas]]); } });
  bindTables(v);
}

/* ---- Guía ---- */
var speaking = false, spRun = 0;
function spoken(t) { return t.replace(/(\d)\.(\d{3})/g, '$1$2').replace(/(\d{1,2}):00/g, '$1 horas').replace(/(\d{1,2}):(\d{2})/g, '$1 y $2').replace(/(\d+)\/(\d{4})/g, '$1 de $2').replace(/(\d+)\s?%/g, '$1 por ciento'); }
function stopSpeech() { spRun++; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} speaking = false; var b = $('#listen'); if (b) b.textContent = 'Escuchar el resumen'; }
function startSpeech(texts) {
  if (!window.speechSynthesis) return false;
  stopSpeech(); var run = ++spRun; speaking = true; var b = $('#listen'); if (b) b.textContent = 'Parar';
  var v = speechSynthesis.getVoices().filter(function (x) { return /^es/i.test(x.lang); }).sort(function (a, b) { var f = function (x) { return (/^es[-_]ES/i.test(x.lang) ? 4 : 0) + (/natural|online|neural/i.test(x.name) ? 3 : 0) + (/google/i.test(x.name) ? 1 : 0); }; return f(b) - f(a); })[0];
  var sents = texts.join(' ').replace(/([.!?])\s+/g, '$1\u0001').split('\u0001'), i = 0;
  (function next() {
    if (run !== spRun) return;
    if (i >= sents.length) { stopSpeech(); return; }
    var u = new SpeechSynthesisUtterance(spoken(sents[i++])); u.lang = 'es-ES'; if (v) u.voice = v;
    u.onend = next; u.onerror = function () { if (run === spRun) stopSpeech(); };
    speechSynthesis.speak(u);
  })();
  return true;
}
function viewGuia() {
  var A = function (t, body, open) { return '<details class="acc"' + (open ? ' open' : '') + '><summary>' + t + '</summary><div class="body">' + body + '</div></details>'; };
  return '<section class="card"><div class="sec-h"><div><h2>Cómo funciona la bolsa</h2><p class="hint">Seis minutos de lectura, o unos cuatro de audio.</p></div><button class="btn" id="listen" type="button">Escuchar el resumen</button></div></section>' +
    '<section>' +
    A('Qué es la bolsa', '<p>La bolsa de Justicia no es una convocatoria que reparta plazas de golpe. Es una lista permanente de personas, una por cada cuerpo, de la que la Conselleria va ofreciendo puestos temporales cada semana. Está regulada por la Orden 30/2025, de 1 de agosto. Las listas se formaron una sola vez, con carácter definitivo el 14 de noviembre de 2025. La norma prevé una nueva edición con baremo cada dos años; la primera tocaría hacia agosto de 2026 y no tengo confirmación de que se haya convocado.</p>', true) +
    A('Los cuatro grupos', '<p>Dentro de cada cuerpo, la lista tiene cuatro grupos, y va en este orden. El grupo 1, por baremo de méritos. El grupo 2, personas que ya han trabajado como interinas, ordenadas por la fecha de su primera toma de posesión. El grupo 3, quienes aprobaron al menos el primer ejercicio de una oposición en los últimos cinco años, con los más recientes primero. Y el grupo 4, una reserva para quienes alcanzaron al menos el 30 % de la nota del primer ejercicio.</p>') +
    A('El ciclo de cada semana', '<p>Cada semana se repite el mismo ciclo. El viernes por la tarde se publica el listado provisional de ofertas. Desde el lunes a las 10:00 hasta el martes a las 9:59, quien quiere participar pide los puestos en la aplicación Némesis, con certificado digital, y los ordena por preferencia. El martes se adjudica según el orden de la lista y se publican los puestos adjudicados y el listado completo. Hay pausas por Semana Santa, a principios de mayo y casi todo agosto, y no existe un calendario oficial por adelantado.</p>') +
    A('Tres tipos de oferta', '<p>La vacante dura hasta que la cubra personal de carrera, con un máximo de tres años. La sustitución temporal dura mientras la persona titular no vuelve, por enfermedad, comisión de servicios, maternidad y casos parecidos. Y el refuerzo tiene una fecha de fin, con posibles prórrogas. En las últimas semanas ha habido entre 20 y 50 ofertas cada semana, normalmente con más sustituciones que vacantes.</p>') +
    A('Después de la adjudicación', '<p>Si te adjudican un puesto, unas dos semanas después sales de las listas. Es lo que ocurre en prácticamente todos los casos que se han podido seguir. Algunas personas vuelven: ya han reaparecido el 24 % de quienes tomaron una sustitución, el 8 % de quienes tomaron una vacante y ninguna de las personas con refuerzo, porque casi todos los refuerzos siguen en vigor. La mayoría de quienes venían del grupo 3 o del grupo 4 reaparece en el grupo 2, el de interinos, no en su grupo de origen.</p>') +
    A('Cómo se pasa de un grupo a otro', '<p>Un grupo no es para siempre: la lista se mueve en dos situaciones.</p><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:stretch;margin:10px 0"><div style="flex:1 1 96px;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--tint);text-align:center"><b>Grupos 3 y 4</b><br><span style="font-size:12px;color:var(--muted)">reserva de oposiciones</span></div><div style="flex:0 1 110px;align-self:center;text-align:center;font-size:12px;color:var(--muted)">Al empezar a trabajar<br><b style="font-size:18px">→</b></div><div style="flex:1 1 96px;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--tint);text-align:center"><b>Grupo 2</b><br><span style="font-size:12px;color:var(--muted)">interinos</span></div><div style="flex:0 1 110px;align-self:center;text-align:center;font-size:12px;color:var(--muted)">Rebaremación<br><b style="font-size:18px">⇢</b></div><div style="flex:1 1 96px;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--tint);text-align:center"><b>Grupo 1</b><br><span style="font-size:12px;color:var(--muted)">por baremo</span></div></div><p><span class="pill ok">Oficial</span> <b>De los grupos 3 y 4 al grupo 2, al empezar a trabajar.</b> Quien consigue su primer nombramiento como interino pasa al grupo 2. Las resoluciones de la Conselleria sobre las listas lo recogen como «cambios de grupos del 3 y 4 al grupo 2», y es lo que se ve en los datos: de 59 personas que volvieron a las listas viniendo del 3 o del 4, 51 reaparecieron en el 2. Las listas se actualizan con el tiempo; el sindicato STAJ habla de una actualización mensual, y aquí se ven cambios cada semana.</p><p><span class="pill warn">Según el STAJ · sin confirmar</span> <b>Del grupo 2 al grupo 1, solo con una rebaremación.</b> Es una nueva valoración de méritos. El sindicato STAJ dice que, según la Dirección General de Justicia, podría hacerse en noviembre de 2026 y después cada dos años. No hemos encontrado una confirmación oficial, y en las personas que hemos podido seguir nadie ha pasado del 2 al 1. Trátalo como una previsión.</p><p class="hint">Los requisitos exactos de cada grupo están en la Orden 30/2025 y en las resoluciones que publica la Conselleria. Si hay una diferencia con esta guía, vale lo oficial.</p>') +
    A('Cómo leer esta web', '<p>Las listas oficiales no numeran las filas. Esta web cuenta la posición de cada persona dentro de su cuerpo y su grupo en el listado completo de cada semana, y calcula el corte: la última posición de ese grupo que obtuvo plaza. Es un dato real pero no una promesa. Las listas cambian cada semana, entran y salen personas sin que haya una edición nueva, y aquí no se sabe cuántas ofertas encajan con tu zona o con tu cuerpo.</p>') +
    A('Fuentes y límites', '<p>Los datos salen de los PDF oficiales publicados por la Conselleria de Justicia en su web de adjudicación de ofertas de empleo temporal. Esta es una web independiente y no oficial, y no sustituye a la información oficial. Todo está agregado: no se publican nombres, DNI ni datos personales. Si ves un error, contrasta siempre con el PDF original.</p>') +
    '</section>' +
    '<section class="card"><div class="sec-h"><h2>Área personal</h2><span class="pill">Vista previa</span></div><p class="hint">Consultar ofertas, zonas y datos es gratis. El área personal es gratis hasta el 31 de diciembre de 2026 y, desde 2027, cuesta 9,99 € por todo el año 2027, sin renovación automática.</p><div class="row" style="margin-top:12px"><a class="btn primary" href="#cuenta">Ver cómo será</a></div></section>';
}
function afterGuia() {
  $('#listen').addEventListener('click', function () {
    if (speaking) { stopSpeech(); return; }
    var texts = $$('.acc .body').map(function (b) { return b.textContent; }).slice(0, 5);
    if (!startSpeech(texts)) { $('#listen').textContent = 'Tu navegador no tiene voz'; }
  });
}

/* ---------- router ---------- */
/* ---------- Mapa (mapa propio con teselas de OpenStreetMap; sin librerías externas) ---------- */
var MP = { cu: 'all', tipo: 'all', est: 'all', per: 'last', rad: 0, home: null, c: null, z: null, sel: null };
var TILE_URL = 'https://tile.openstreetmap.org/', ZMIN = 6, ZMAX = 13;
function mercX(lon, z) { return (lon + 180) / 360 * 256 * Math.pow(2, z); }
function mercY(lat, z) { var s = Math.sin(rad(Math.max(-85, Math.min(85, lat)))); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * Math.pow(2, z); }
function unX(x, z) { return x / (256 * Math.pow(2, z)) * 360 - 180; }
function unY(y, z) { var n = Math.PI - 2 * Math.PI * y / (256 * Math.pow(2, z)); return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); }
function mapHome() { if (MP.home == null) MP.home = homeIdx(); return MP.home; }
function mapPoints() {
  var by = {}, hxy = MP.rad ? D.xy[mapHome()] : null, from = MP.per === 'last' ? TOPC : MP.per === 'adj' ? last.c : TOPC - 3, to = MP.per === 'adj' ? last.c : TOPC;
  allOffers.forEach(function (o) {
    if (o.c < from || o.c > to) return;
    if (MP.est === 'adj' && !(o.a > 0)) return;
    if (MP.est === 'sin' && o.a !== 0) return;
    if (MP.cu !== 'all' && o.cu !== MP.cu) return;
    if (MP.tipo !== 'all' && o.tipo !== MP.tipo) return;
    if (hxy && km(hxy, D.xy[o.pi]) > MP.rad) return;
    var p = by[o.pi] || (by[o.pi] = { pi: o.pi, pob: o.pob, prov: o.prov, n: 0, na: 0, ns: 0, t: [0, 0, 0], list: [] });
    if (o.a > 0) p.na++; else if (o.a === 0) p.ns++;
    p.n++; if (o.tipo >= 0 && o.tipo < 3) p.t[o.tipo]++; p.list.push(o);
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || a.pob.localeCompare(b.pob, 'es'); });
}
function mapFit(W, H, pts) {
  var ll = pts.map(function (p) { return D.xy[p.pi]; });
  if (MP.rad) { var h = D.xy[mapHome()], dLat = MP.rad / 111, dLon = MP.rad / (111 * Math.cos(rad(h[0]))); ll.push([h[0] + dLat, h[1] + dLon], [h[0] - dLat, h[1] - dLon]); }
  if (!ll.length) ll = [[37.85, -1.4], [40.8, 0.55]];
  var a = Math.min.apply(null, ll.map(function (x) { return x[0]; })), b = Math.max.apply(null, ll.map(function (x) { return x[0]; })),
      c = Math.min.apply(null, ll.map(function (x) { return x[1]; })), d = Math.max.apply(null, ll.map(function (x) { return x[1]; }));
  var pad = 56, z = ZMAX;
  for (; z > ZMIN; z--) { if (mercX(d, z) - mercX(c, z) <= W - 2 * pad && mercY(a, z) - mercY(b, z) <= H - 2 * pad) break; }
  if (ll.length === 1) z = Math.min(z, 10);
  MP.z = z; MP.c = [unY((mercY(a, z) + mercY(b, z)) / 2, z), unX((mercX(c, z) + mercX(d, z)) / 2, z)];
}
function mapaCerrado() { return !!(ACC && !(ACC.loggedIn && ACC.loggedIn())); } // con la base de datos conectada, el mapa es solo para cuentas registradas
function viewMapa() {
  if (mapaCerrado()) return '<section class="card" id="mapa-cerrado"><div class="sec-h"><div><h2>Mapa de ofertas</h2><p class="hint">Mira dónde salen las ofertas de la semana, cerca de ti y por cuerpo.</p></div><span class="pill">Solo con cuenta</span></div>' +
    '<p style="margin-top:12px">Para ver el mapa tienes que estar registrado. Es gratis hasta el 31 de diciembre de 2026.</p><div class="row" style="margin-top:12px"><button class="btn primary" type="button" id="mp-up">Crear cuenta gratis</button><button class="btn" type="button" id="mp-in">Ya tengo cuenta · Entrar</button></div></section>';
  var pts = mapPoints(), tot = pts.reduce(function (s, p) { return s + p.n; }, 0), nAdj = pts.reduce(function (s, p) { return s + p.na; }, 0), nSin = pts.reduce(function (s, p) { return s + p.ns; }, 0);
  var sel = function (k, label, arr) { return '<div class="field"><label for="mf-' + k + '">' + label + '</label><select class="input" id="mf-' + k + '" data-mf="' + k + '">' + arr.map(function (x) { return '<option value="' + x[0] + '"' + (String(MP[k]) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>'; };
  var homes = D.pobs.map(function (p, i) { return { i: i, n: dpob(p) }; }).sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
  var mx = pts.length ? pts[0].n : 1;
  return '<section class="card"><div class="sec-h"><div><h2>Mapa de ofertas</h2><p class="hint">Cada círculo es una población: el número son sus ofertas y el color, el tipo. Pulsa uno para ver cada oferta y si se adjudicó o quedó sin cubrir. Con «Resultado» ves solo las adjudicadas o las que no se cubrieron.</p></div></div>' +
    '<div class="mpf" style="margin-top:12px">' + sel('per', 'Periodo', [['last', provW ? 'Esta semana (provisional)' : 'Esta semana']].concat(provW ? [['adj', 'Última adjudicación (conv. ' + last.c + ')']] : [], [['4', 'Últimas 4 semanas']])) + sel('est', 'Resultado', [['all', 'Todas'], ['adj', 'Adjudicadas'], ['sin', 'Sin cubrir']]) +
    sel('cu', 'Cuerpo', [['all', 'Todos']].concat(CUCHIPS)) + sel('tipo', 'Tipo', [['all', 'Todos'], [0, 'Vacante'], [1, 'Sustitución'], [2, 'Refuerzo']]) +
    sel('rad', 'Distancia', [[0, 'Sin límite'], [15, 'Hasta 15 km'], [30, 'Hasta 30 km'], [60, 'Hasta 60 km'], [100, 'Hasta 100 km']]) +
    (MP.rad ? '<div class="field"><label for="mp-home">Desde</label><select class="input" id="mp-home">' + homes.map(function (h) { return '<option value="' + h.i + '"' + (h.i === mapHome() ? ' selected' : '') + '>' + esc(h.n) + '</option>'; }).join('') + '</select></div>' : '') + '</div></section>' +
    '<section class="card" style="padding:12px"><div class="sec-h" style="padding:2px 4px 10px"><p style="margin:0"><b class="num">' + tot + '</b> ' + (tot === 1 ? 'oferta' : 'ofertas') + ' en <b class="num">' + pts.length + '</b> ' + (pts.length === 1 ? 'población' : 'poblaciones') + (nAdj + nSin ? ' · <b class="num">' + nAdj + '</b> ' + (nAdj === 1 ? 'adjudicada' : 'adjudicadas') + ' · <b class="num">' + nSin + '</b> sin cubrir' : '') + '</p>' +
    '<div class="legend">' + TIP.map(function (t) { return '<span><i class="dot d-' + t.cls + '"></i>' + t.n + '</span>'; }).join('') + (MP.rad ? '<span><i class="dot" style="background:var(--brand)"></i>Desde aquí</span>' : '') + '</div></div>' +
    '<div class="map" id="map" role="group" tabindex="0" aria-label="Mapa de ofertas. Flechas para moverlo, más y menos para el zoom."><div class="mp-tiles"></div><div class="mp-mk"></div>' +
    '<div class="mp-ctl"><button type="button" data-mc="in" aria-label="Acercar">+</button><button type="button" data-mc="out" aria-label="Alejar">−</button><button type="button" class="txt" data-mc="fit" aria-label="Ver todas las ofertas" title="Ver todas">Todo</button></div>' +
    '<div class="mp-pop" id="mp-pop" hidden></div>' +
    '<div class="mp-attr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© colaboradores de OpenStreetMap</a></div></div>' +
    (pts.length ? '' : '<p class="hint" style="padding:10px 4px 2px">No hay ofertas con estos filtros. Prueba con otro cuerpo, con más distancia o con las últimas 4 convocatorias.</p>') + '</section>' +
    (pts.length ? '<section class="card"><h3>Poblaciones con ofertas</h3><p class="hint">La misma información en lista. La estrella guarda la población como zona tuya.</p><div style="margin-top:6px">' + pts.map(function (p) {
      return '<div class="zrow"><div class="zname">' + starBtn(p.pob) + '<button class="lnk" type="button" data-mp="' + p.pi + '">' + esc(p.pob) + '</button></div><div class="zbar" style="width:' + Math.max(6, 100 * p.n / mx) + '%">' +
        p.t.map(function (v, i) { return v ? '<i style="flex:' + v + ';background:var(' + TIP[i].v + ')" title="' + TIP[i].n + ': ' + v + '"></i>' : ''; }).join('') + '</div><div class="zn num">' + p.n + '</div></div>';
    }).join('') + '</div></section>' : '');
}
function afterMapa() {
  var v = $('#view');
  if (mapaCerrado()) {
    var go = function (m) { A.mode = m; A.view = 'main'; location.hash = '#cuenta'; };
    $('#mp-up').addEventListener('click', function () { go('up'); }); $('#mp-in').addEventListener('click', function () { go('in'); });
    return;
  }
  $$('select[data-mf]', v).forEach(function (s) {
    s.addEventListener('change', function () {
      var k = s.dataset.mf, x = s.value; MP[k] = (k === 'cu' || k === 'tipo') ? (x === 'all' ? 'all' : +x) : (k === 'rad' ? +x : x);
      MP.sel = null; if (k === 'rad') MP.z = null; render();
    });
  });
  var hs = $('#mp-home'); if (hs) hs.addEventListener('change', function () { MP.home = +hs.value; MP.z = null; MP.sel = null; render(); });
  var el = $('#map', v); if (!el) return;
  var tl = $('.mp-tiles', el), mk = $('.mp-mk', el), pop = $('#mp-pop', el), pts = mapPoints(), W = 0, H = 0, imgs = {}, markers = [], homeEl = null, radEl = null;
  function size() { W = el.clientWidth; H = el.clientHeight; }
  size(); if (!MP.z || !MP.c) mapFit(W, H, pts);
  pts.forEach(function (p) {
    var a = 100 * p.t[0] / p.n, b = a + 100 * p.t[1] / p.n, sz = Math.round(26 + Math.min(16, 5 * Math.log(p.n) / Math.LN2)), e = document.createElement('button');
    e.type = 'button'; e.className = 'mp-m' + (favs.has(p.pob) ? ' fav' : ''); e.dataset.pi = p.pi;
    e.style.width = e.style.height = sz + 'px'; e.style.marginLeft = e.style.marginTop = (-sz / 2) + 'px';
    e.style.background = 'conic-gradient(var(--c-vac) 0 ' + a + '%, var(--c-sus) ' + a + '% ' + b + '%, var(--c-ref) ' + b + '% 100%)';
    e.setAttribute('aria-label', p.pob + ': ' + p.n + (p.n === 1 ? ' oferta' : ' ofertas')); e.innerHTML = '<span>' + p.n + '</span>';
    mk.appendChild(e); markers.push({ p: p, e: e });
  });
  if (MP.rad) { radEl = document.createElement('div'); radEl.className = 'mp-rad'; mk.insertBefore(radEl, mk.firstChild); homeEl = document.createElement('div'); homeEl.className = 'mp-home'; homeEl.title = 'Desde aquí'; mk.appendChild(homeEl); }
  function sweep() {
    var done = true, z = MP.z;
    Object.keys(imgs).forEach(function (k) { var m = imgs[k]; if (m.tz === z && m.need && !m.d) done = false; });
    Object.keys(imgs).forEach(function (k) { var m = imgs[k]; if (!m.need && (m.tz === z || done || Object.keys(imgs).length > 160)) { if (m.im.parentNode) m.im.parentNode.removeChild(m.im); delete imgs[k]; } });
  }
  function draw() {
    if (!el.isConnected) return;
    var z = MP.z, n = Math.pow(2, z), cx = mercX(MP.c[1], z), cy = mercY(MP.c[0], z), left = cx - W / 2, top = cy - H / 2;
    Object.keys(imgs).forEach(function (k) { imgs[k].need = false; });
    var x0 = Math.floor(left / 256), x1 = Math.floor((left + W) / 256), y0 = Math.max(0, Math.floor(top / 256)), y1 = Math.min(n - 1, Math.floor((top + H) / 256));
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) {
      var key = z + '/' + tx + '/' + ty, m = imgs[key];
      if (!m) {
        var im = new Image(); im.alt = ''; im.draggable = false; im.decoding = 'async'; im.className = 'mp-t';
        m = imgs[key] = { im: im, tz: z, tx: tx, ty: ty, d: false, need: true };
        im.onload = im.onerror = (function (mm) { return function (ev) { mm.d = true; if (ev && ev.type === 'error') mm.im.style.visibility = 'hidden'; sweep(); }; })(m);
        im.src = TILE_URL + z + '/' + (((tx % n) + n) % n) + '/' + ty + '.png'; tl.appendChild(im);
      }
      m.need = true;
    }
    Object.keys(imgs).forEach(function (k) {
      var m = imgs[k], f = Math.pow(2, z - m.tz);
      m.im.style.transform = 'translate(' + Math.round(m.tx * 256 * f - left) + 'px,' + Math.round(m.ty * 256 * f - top) + 'px)' + (f === 1 ? '' : ' scale(' + f + ')');
    });
    sweep();
    markers.forEach(function (m) {
      var xy = D.xy[m.p.pi]; m.e.style.transform = 'translate(' + (mercX(xy[1], z) - left).toFixed(1) + 'px,' + (mercY(xy[0], z) - top).toFixed(1) + 'px)';
      m.e.style.zIndex = 2 + Math.max(0, 40 - m.p.n);
    });
    if (homeEl) {
      var h = D.xy[mapHome()], hx = mercX(h[1], z) - left, hy = mercY(h[0], z) - top, rp = MP.rad * 1000 / (156543.03392 * Math.cos(rad(h[0])) / n);
      homeEl.style.transform = 'translate(' + hx.toFixed(1) + 'px,' + hy.toFixed(1) + 'px)';
      radEl.style.width = radEl.style.height = (2 * rp).toFixed(1) + 'px'; radEl.style.transform = 'translate(' + (hx - rp).toFixed(1) + 'px,' + (hy - rp).toFixed(1) + 'px)';
    }
    el.dataset.z = z;
  }
  function zoomAt(dz, px, py) {
    var z = MP.z, nz = Math.max(ZMIN, Math.min(ZMAX, z + dz)); if (nz === z) return;
    if (px == null) { px = W / 2; py = H / 2; }
    var wx = mercX(MP.c[1], z) - W / 2 + px, wy = mercY(MP.c[0], z) - H / 2 + py, f = Math.pow(2, nz - z);
    MP.z = nz; MP.c = [unY(wy * f - (py - H / 2), nz), unX(wx * f - (px - W / 2), nz)]; draw();
  }
  function panBy(dx, dy) { var z = MP.z; MP.c = [Math.max(-80, Math.min(80, unY(mercY(MP.c[0], z) + dy, z))), unX(mercX(MP.c[1], z) + dx, z)]; draw(); }
  function popHtml(p) {
    return '<div class="mp-ph"><div><b>' + esc(p.pob) + '</b><div class="hint">' + (p.prov !== 'Sin provincia' ? esc(p.prov) + ' · ' : '') + p.n + (p.n === 1 ? ' oferta' : ' ofertas') + (p.na + p.ns ? ' · ' + p.na + (p.na === 1 ? ' adjudicada' : ' adjudicadas') + ' · ' + p.ns + ' sin cubrir' : '') + '</div></div><div class="row" style="flex-wrap:nowrap;gap:2px">' + starBtn(p.pob) + '<button type="button" class="mp-x" data-mc="close" aria-label="Cerrar">×</button></div></div>' +
      '<ul class="mp-list">' + p.list.map(function (o) { return '<li><span class="mp-lc">' + esc(o.centro) + '</span><span class="row">' + pillTipo(o.tipo) + '<span class="pill">' + CUN[o.cu] + '</span>' + (o.c !== TOPC ? '<span class="pill">Conv. ' + o.c + '</span>' : '') + resPill(o) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="row"><button type="button" class="btn small" data-mc="ver">Ver en Ofertas</button>' + (NEM ? '<button type="button" class="btn small primary" data-mc="pedir">Pedir plaza · Mi cuenta</button>' : '') + '</div>';
  }
  function select(pi, center) {
    var m = markers.filter(function (x) { return x.p.pi === pi; })[0];
    markers.forEach(function (x) { x.e.classList.toggle('on', x === m); });
    if (!m) { MP.sel = null; pop.hidden = true; return; }
    MP.sel = pi; pop.innerHTML = popHtml(m.p); pop.hidden = false; pop.scrollTop = 0;
    bindFavs(pop, function () { render(); });
    if (center) { var z = MP.z, xy = D.xy[pi]; MP.c = [unY(mercY(xy[0], z) + H * (W < 760 ? 0.2 : 0), z), unX(mercX(xy[1], z) + (W >= 760 ? -W * 0.18 : 0), z)]; draw(); }
  }
  /* arrastrar, pellizcar, rueda, teclado */
  var ptr = {}, drag = null, pinch = null, lastWheel = 0;
  el.addEventListener('pointerdown', function (ev) {
    if (ev.target.closest('.mp-pop, .mp-ctl, .mp-attr')) return;
    ptr[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    var ids = Object.keys(ptr);
    if (ids.length === 1) drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cx: mercX(MP.c[1], MP.z), cy: mercY(MP.c[0], MP.z), on: false };
    else if (ids.length === 2) { var a = ptr[ids[0]], b = ptr[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; }
  });
  el.addEventListener('pointermove', function (ev) {
    if (!ptr[ev.pointerId]) return; ptr[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    if (drag && drag.id === ev.pointerId) {
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.on && Math.hypot(dx, dy) > 5) { drag.on = true; try { el.setPointerCapture(ev.pointerId); } catch (e) {} el.classList.add('drag'); }
      if (drag.on) { MP.c = [Math.max(-80, Math.min(80, unY(drag.cy - dy, MP.z))), unX(drag.cx - dx, MP.z)]; draw(); }
    }
  });
  function up(ev) {
    delete ptr[ev.pointerId];
    if (pinch && Object.keys(ptr).length < 2) {
      var r = pinch.last == null ? 1 : pinch.last / pinch.d, bb = el.getBoundingClientRect();
      if (r > 1.3) zoomAt(r > 2.6 ? 2 : 1, pinch.mx - bb.left, pinch.my - bb.top); else if (r < 0.77) zoomAt(r < 0.38 ? -2 : -1);
      pinch = null;
    }
    if (drag && drag.id === ev.pointerId) { drag = null; el.classList.remove('drag'); }
  }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('pointermove', function (ev) {
    if (pinch && ptr[ev.pointerId]) { var ids = Object.keys(ptr); if (ids.length === 2) { var a = ptr[ids[0]], b = ptr[ids[1]]; pinch.last = Math.hypot(a.x - b.x, a.y - b.y); } }
  });
  el.addEventListener('wheel', function (ev) {
    ev.preventDefault(); var t = Date.now(); if (t - lastWheel < 240) return; lastWheel = t;
    var r = el.getBoundingClientRect(); zoomAt(ev.deltaY < 0 ? 1 : -1, ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });
  el.addEventListener('dblclick', function (ev) {
    if (ev.target.closest('.mp-pop, .mp-ctl, .mp-m')) return; var r = el.getBoundingClientRect(); zoomAt(1, ev.clientX - r.left, ev.clientY - r.top);
  });
  el.addEventListener('keydown', function (ev) {
    if (ev.target !== el) { if (ev.key === 'Escape' && !pop.hidden) { select(null); } return; }
    var k = ev.key, s = 90;
    if (k === 'ArrowLeft') panBy(-s, 0); else if (k === 'ArrowRight') panBy(s, 0); else if (k === 'ArrowUp') panBy(0, -s); else if (k === 'ArrowDown') panBy(0, s);
    else if (k === '+' || k === '=') zoomAt(1); else if (k === '-' || k === '_') zoomAt(-1); else return;
    ev.preventDefault();
  });
  el.addEventListener('click', function (ev) {
    var mc = ev.target.closest('[data-mc]'), m = ev.target.closest('.mp-m');
    if (m) { select(+m.dataset.pi, true); return; }
    if (!mc) return; var a = mc.dataset.mc;
    if (a === 'in') zoomAt(1); else if (a === 'out') zoomAt(-1); else if (a === 'fit') { mapFit(W, H, pts); draw(); }
    else if (a === 'close') select(null);
    else if (a === 'pedir') { GO_NEM = true; location.hash = '#cuenta'; }
    else if (a === 'ver' && MP.sel != null) { var p = markers.filter(function (x) { return x.p.pi === MP.sel; })[0]; if (p) { F = { conv: MP.per === 'last' ? 'last' : 'all', cu: 'all', prov: 'all', tipo: 'all', q: '', mine: false, pob: p.p.pob, shown: 24 }; location.hash = '#ofertas'; } }
  });
  $$('button[data-mp]', v).forEach(function (b) { b.addEventListener('click', function () { var pi = +b.dataset.mp; if (MP.z < 9) { MP.z = 9; } select(pi, true); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); });
  bindFavs(v, function () { render(); });
  redraws.push(function () { size(); draw(); });
  draw();
  if (MP.sel != null) select(MP.sel, false);
}

/* ---------- Némesis: plazo de peticiones (lunes 10:00 a martes 9:59, hora de la península) ---------- */
function plazoAbierto() {
  var p = {};
  try { new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; }); } catch (e) { return null; }
  var d = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday]; if (d == null) return null;
  var t = d * 1440 + (+p.hour % 24) * 60 + +p.minute;
  return t >= 1440 + 600 && t <= 2 * 1440 + 599;
}
function nemCard() {
  if (!NEM) return '';
  var ab = plazoAbierto();
  var chip = ab === true ? '<span class="pill ok">Plazo abierto · hasta el martes a las 9:59</span>' : ab === false ? '<span class="pill">Plazo cerrado · abre el lunes a las 10:00</span>' : '';
  return '<section class="card nem" id="nem-card"><div class="sec-h"><div><h3>Pedir plazas</h3><p class="hint">Las peticiones se hacen en Némesis, la aplicación de la Generalitat, con tu certificado digital. Desde el lunes a las 10:00 hasta el martes a las 9:59.</p></div>' + chip + '</div>' +
    '<div class="row"><a class="btn primary" id="nem-go" href="' + esc(NEM) + '" target="_blank" rel="noopener noreferrer">Ir a Némesis ↗</a></div>' +
    '<p class="hint">Se abre en otra pestaña. Esta web es independiente: no pide ni guarda nada de Némesis.</p></section>';
}

var ROUTES = { cuenta: [viewCuenta, afterCuenta], inicio: [viewInicio, afterInicio], ofertas: [viewOfertas, afterOfertas], zonas: [viewZonas, afterZonas], mapa: [viewMapa, afterMapa], datos: [viewDatos, afterDatos], guia: [viewGuia, afterGuia] };
function render() {
  var h = (location.hash || '#inicio').slice(1); if (!ROUTES[h]) h = 'inicio';
  hideTip(); stopSpeech(); redraws.length = 0;
  $('#view').innerHTML = (NOTE ? '<div class="callout note-top" role="status">' + esc(NOTE) + '</div>' : '') + ROUTES[h][0]();
  syncAcct();
  var ac = $('#acct'); if (h === 'cuenta') ac.setAttribute('aria-current', 'page'); else ac.removeAttribute('aria-current');
  $$('.tab').forEach(function (t) { if (t.dataset.r === h) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  ROUTES[h][1]();
}
var lastRoute = '';
window.addEventListener('hashchange', function () { render(); if ((location.hash || '#inicio') !== lastRoute) window.scrollTo(0, 0); lastRoute = location.hash || '#inicio'; });
window.addEventListener('resize', debounce(function () { redraws.forEach(function (f) { f(); }); }, 120));
window.addEventListener('pagehide', stopSpeech);

/* menú desplegable de Mi cuenta (solo con sesión iniciada; sin sesión es un enlace a la pantalla de entrada) */
var acctEl = $('#acct'), menuEl = $('#acctmenu');
function syncAcct() {
  var on = !!(ACC && ACC.loggedIn && ACC.loggedIn());
  if (on) { acctEl.setAttribute('aria-haspopup', 'menu'); if (!acctEl.hasAttribute('aria-expanded')) acctEl.setAttribute('aria-expanded', 'false'); }
  else { acctEl.removeAttribute('aria-haspopup'); acctEl.removeAttribute('aria-expanded'); menuEl.hidden = true; }
}
function closeMenu() { menuEl.hidden = true; if (acctEl.hasAttribute('aria-expanded')) acctEl.setAttribute('aria-expanded', 'false'); }
function goCuenta(view) { A.view = view; if ((location.hash || '') !== '#cuenta') location.hash = '#cuenta'; else accLoad(); }
function openMenu() {
  var nom = nombreGuardado();
  Promise.resolve(A.admin == null ? ACC.esAdmin().then(function (v) { A.admin = !!v; return A.admin; }, function () { A.admin = false; return false; }) : A.admin).then(function (adm) {
    menuEl.innerHTML = '<div class="who">' + (nom ? '<b>' + esc(bonito(nom)) + '</b>' : '') + '<span class="muted">' + esc(ACC.email()) + '</span>' + (adm ? '<span><span class="pill ok">Administrador</span></span>' : '') + '</div>' +
      '<button type="button" role="menuitem" data-m="main">Mi puesto</button>' +
      (NEM ? '<a class="mi" role="menuitem" id="m-nem" href="' + esc(NEM) + '" target="_blank" rel="noopener noreferrer">Pedir plazas en Némesis ↗</a>' : '') +
      '<button type="button" role="menuitem" data-m="invitar">Invitar compañeros</button>' +
      '<button type="button" role="menuitem" data-m="ajustes">Ajustes</button>' +
      '<button type="button" role="menuitem" data-m="sugerencias">Sugerencias o averías</button>' +
      '<a class="mi" role="menuitem" href="' + TELEGRAM_URL + '" target="_blank" rel="noopener noreferrer">Canal de Telegram ↗</a>' +
      (adm ? '<div class="sep"></div><a class="mi" role="menuitem" href="admin.html">Administración · subir PDF</a><button type="button" role="menuitem" data-m="usuarios">Administración · usuarios</button><button type="button" role="menuitem" data-m="testers">Administración · testers Google Play</button><button type="button" role="menuitem" data-m="buzon">Administración · sugerencias<span class="pill warn" id="m-buz" hidden style="margin-left:6px"></span></button><button type="button" role="menuitem" data-m="test">Modo prueba · cambiar nombre</button>' : '') +
      '<div class="sep"></div><button type="button" role="menuitem" data-m="out">Cerrar sesión</button>';
    menuEl.hidden = false; acctEl.setAttribute('aria-expanded', 'true');
    var f = $('[role=menuitem]', menuEl); if (f) f.focus();
    if (adm && ACC.adminSugNuevas) ACC.adminSugNuevas().then(function (n) { var b = $('#m-buz'); if (b && n > 0) { b.textContent = n + (n === 1 ? ' nueva' : ' nuevas'); b.hidden = false; } }, function () {});
  });
}
acctEl.addEventListener('click', function (ev) {
  if (!(ACC && ACC.loggedIn && ACC.loggedIn())) return;
  ev.preventDefault();
  if (!menuEl.hidden) closeMenu(); else openMenu();
});
menuEl.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-m]');
  if (!b) { if (ev.target.closest('a')) closeMenu(); return; }
  closeMenu(); var m = b.dataset.m;
  if (m === 'out') ACC.signOut().then(function () { A.me = null; A.admin = null; A.view = 'main'; A.mode = 'in'; syncAcct(); if ((location.hash || '') !== '#cuenta') location.hash = '#cuenta'; else accAuth(); });
  else if (m === 'invitar') { GO_INV = true; goCuenta('main'); }
  else goCuenta(m);
});
menuEl.addEventListener('keydown', function (ev) {
  var items = $$('[role=menuitem]', menuEl), i = items.indexOf(document.activeElement);
  if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
});
document.addEventListener('click', function (ev) { if (!menuEl.hidden && !ev.target.closest('#acctwrap')) closeMenu(); });
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !menuEl.hidden) { closeMenu(); acctEl.focus(); } });
window.addEventListener('hashchange', closeMenu);

/* tema */
function applyTheme(t) { if (t === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
var theme = store.get('theme', 'system'); applyTheme(theme);
$('#theme').addEventListener('click', function () {
  var dark = document.documentElement.getAttribute('data-theme') === 'dark' || (!document.documentElement.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
  theme = dark ? 'light' : 'dark'; store.set('theme', theme); applyTheme(theme);
});
$('#foot').innerHTML = 'JusticiaCV es una web independiente y no oficial. Los datos proceden de los listados publicados por la Conselleria de Justicia (convocatorias 1 a ' + last.c + '/2026, hasta el ' + fmtD(last.f) + ') y se muestran agregados, sin nombres ni DNI. No sustituyen a la información oficial: contrasta siempre con el PDF original en la <a href="https://cjusticia.gva.es/es/web/justicia/adjudicacio-ofertes-ocupacio" target="_blank" rel="noopener">web oficial de la Conselleria de Justicia</a> (<a href="https://cjusticia.gva.es/es/web/justicia/convocatories-anteriors" target="_blank" rel="noopener">convocatorias anteriores</a>). <a href="politica-privacidad.html">Política de privacidad</a> · <a href="aviso-legal.html">Aviso legal</a> · <a href="condiciones-venta.html">Condiciones de venta</a> · <a href="' + TELEGRAM_URL + '" target="_blank" rel="noopener">Canal de Telegram</a>';
lastRoute = location.hash || '#inicio';
render();
})();
