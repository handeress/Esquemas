/* uso.js 2.2 · registro de uso y diagnóstico de las apps de Andrés (sin contenido).
   2.0 (17/12/2026), diagnóstico: archivos que no cargan (ruta y código), cargas lentas (> 4 s) y tiempo promedio por tipo,
   ítems abiertos (solo su código), avisos que la app le mostró a Andrés, versión por día y pantallas leídas de S.vista
   en las apps sin hash. Lo lee herramientas/diagnostico.py.
   2.1 (17/12/2026): botones por nombre (data-uso, aria-label o id del botón; nunca su texto ni lo escrito), para saber qué funciones se usan.
   2.2 (28/12/2026): tiempo ACTIVO. Solo cuenta mientras se toca, desliza o escribe; tras 1 minuto sin tocar deja de sumar.
   'act' y 'pantallas' son tiempo activo; 'seg' sigue siendo la app a la vista (solo para comparar con los meses de antes).
   Registra: aperturas, equipo, tiempo por pantalla, clics por pantalla, llamadas a GitHub (ok/falla) y errores.
   No registra textos, nombres, precios ni nada escrito por Andrés.
   Guarda en este equipo y sube un archivo por equipo y mes a Bitacora-datos/uso/<app>/<AAAA-MM>-<equipo>.json
   con la llave de la Bitácora (o la llave propia que la app tenga). Uso: <script src="uso.js" data-app="nombre"></script> en el <head>. */
(function () {
  'use strict';
  var s = document.currentScript, APP = (s && s.dataset.app) || location.pathname.split('/')[1] || 'app';
  var K = 'uso_' + APP, KE = 'uso_equipo', fetchOrig = window.fetch.bind(window);
  var celular = /Android|iPhone|iPad/i.test(navigator.userAgent);
  var equipo = localStorage.getItem(KE);
  if (!equipo) { equipo = (celular ? 'cel-' : 'pc-') + Math.random().toString(36).slice(2, 7); localStorage.setItem(KE, equipo); }
  function hoy() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function leer() { try { return JSON.parse(localStorage.getItem(K)) || { dias: {} }; } catch (e) { return { dias: {} }; } }
  var U = leer();
  function dia() { var d = hoy(); var x = U.dias[d] || (U.dias[d] = { aperturas: 0, seg: 0, act: 0, pantallas: {}, clics: {}, gh: { ok: 0, falla: 0, codigos: {} }, errores: {} });
    ['fallas', 'cargas', 'lentos', 'abiertos', 'avisos', 'botones'].forEach(function (k) { if (!x[k]) x[k] = {}; }); if (!x.version) x.version = version(); return x; }
  function contar(o, k, max) { if (!(k in o) && Object.keys(o).length >= (max || 40)) k = 'otros'; o[k] = (o[k] || 0) + 1; }
  function guardar() { try { localStorage.setItem(K, JSON.stringify(U)); } catch (e) {} }
  function version() { try { if (typeof VERSION_APP !== 'undefined') return String(VERSION_APP); } catch (e) {} try { if (typeof VERSION !== 'undefined') return String(VERSION); } catch (e) {} return ''; }
  // Pantalla = primera parte del hash, sin ids (ej. #p/abc123 -> p)
  function estado() { try { if (typeof S === 'object' && S && typeof S.vista === 'string') return S; } catch (e) {} return null; }
  function pantallaS(e) { var v = e.vista, t = e.tab || e.pest; return (/^[a-z][a-z\-_]{0,20}$/i.test(v) ? v : 'otra') + (typeof t === 'string' && /^[a-z]{1,15}$/i.test(t) && v !== 'inicio' ? '-' + t : ''); }
  function itemS(e) { var v = e.tema || e.cuadro || e.mueble || e.modelo || e.lista || e.id; if (v && typeof v === 'object') v = v.id; v = String(v || ''); return /^[\w\-.]{1,60}$/.test(v) ? v : ''; }
  function pantalla() { var e = estado(); if (e) return pantallaS(e); var h = (location.hash || '#inicio').slice(1).split(/[/?&=]/)[0]; return /^[a-z][a-z\-_]{0,20}$/i.test(h) ? h.toLowerCase() : 'otra'; }
  var actual = pantalla(), desde = Date.now(), visible = document.visibilityState !== 'hidden';
  // Tiempo activo: de la última vez que tocó hasta ahora, máximo QUIETO. 'corte' marca hasta dónde ya se sumó.
  var QUIETO = 60000, toque = 0, corte = Date.now();
  function sumarActivo() {
    var ahora = Date.now(), fin = Math.min(ahora, toque + QUIETO), t = fin - corte; corte = ahora;
    if (!visible || !toque || t <= 0) return; var d = dia(); d.act = Math.round(((d.act || 0) + t / 1000) * 10) / 10; d.pantallas[actual] = Math.round(((d.pantallas[actual] || 0) + t / 1000) * 10) / 10;
  }
  function tocar() { var a = Date.now(); if (a - toque < 1000) return; sumarActivo(); toque = a; }
  ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'scroll', 'keydown', 'input'].forEach(function (e) { window.addEventListener(e, tocar, { capture: true, passive: true }); });
  function sumarTiempo() {
    sumarActivo(); if (!visible) return; var t = Math.round((Date.now() - desde) / 1000); desde = Date.now();
    if (t <= 0 || t > 3600) return; var d = dia(); d.seg += t;
  }
  dia().aperturas++; guardar();
  window.addEventListener('hashchange', function () { sumarTiempo(); actual = pantalla(); guardar(); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { sumarTiempo(); visible = false; guardar(); subir(false); }
    else { visible = true; desde = corte = Date.now(); toque = 0; }
  });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button,a,[onclick],[role=button],input[type=checkbox],label');
    if (!b) return; var d = dia(); d.clics[actual] = (d.clics[actual] || 0) + 1;
    var n = (b.getAttribute('data-uso') || b.getAttribute('aria-label') || (/^[a-z][\w-]{0,25}$/i.test(b.id) ? b.id : '') || '').replace(/\d+/g, '#').trim().slice(0, 40);
    if (n) contar(d.botones, n, 80); guardar();
  }, true);
  function error(msg, donde) {
    var m = String(msg || 'error').replace(/["'«»][^"'«»]{0,80}["'«»]/g, '"…"').slice(0, 120) + (donde ? ' @' + donde : '');
    var d = dia(); d.errores[m] = (d.errores[m] || 0) + 1; guardar();
  }
  window.addEventListener('error', function (e) { error(e.message, (e.lineno || '') + (e.colno ? ':' + e.colno : '')); });
  window.addEventListener('unhandledrejection', function (e) { error(e.reason && (e.reason.message || e.reason)); });
  // Salud de la sincronización: cuenta respuestas de api.github.com
  window.fetch = function (url, opt) {
    var u = String(url && url.url || url), gh = u.indexOf('api.github.com') >= 0;
    var p = fetchOrig(url, opt);
    var t0 = Date.now(), m = (opt && opt.method || 'GET').toUpperCase(), i = u.indexOf('/contents/');
    var ruta = gh && i >= 0 && m === 'GET' ? decodeURIComponent(u.slice(i + 10).split('?')[0]).replace(/[^\w\-./ ]/g, '').slice(0, 90) : '';
    var tipo = ruta ? ((ruta.match(/\.(jpg|jpeg|png|pdf|html|json|ifc|glb)$/i) || [0, 'otro'])[1].toLowerCase().replace('jpeg', 'jpg')) : '';
    function det(cod) { if (!ruta) return; var d = dia(), ms = Date.now() - t0, c = d.cargas[tipo] || (d.cargas[tipo] = { n: 0, ms: 0, max: 0 });
      c.n++; c.ms += ms; if (ms > c.max) c.max = ms; if (ms > 4000) contar(d.lentos, tipo + ' ' + ruta);
      if (cod) contar(d.fallas, cod + ' ' + ruta); }
    if (gh) p.then(function (r) { var d = dia(); if (r.ok || r.status === 404) d.gh.ok++; else { d.gh.falla++; d.gh.codigos[r.status] = (d.gh.codigos[r.status] || 0) + 1; } det(r.ok ? '' : String(r.status)); guardar(); },
                   function () { var d = dia(); d.gh.falla++; d.gh.codigos.red = (d.gh.codigos.red || 0) + 1; det('red'); guardar(); });
    return p;
  };
  // Llave: la de la Bitácora (IndexedDB 'bitacora', store meta, clave token) en este mismo navegador
  function llave() {
    return new Promise(function (ok) {
      try {
        var r = indexedDB.open('bitacora'), nueva = false;
        r.onupgradeneeded = function (e) { nueva = true; e.target.transaction.abort(); };
        r.onerror = function () { ok(''); };
        r.onsuccess = function () { var db = r.result; if (nueva || !db.objectStoreNames.contains('meta')) { db.close(); return ok(''); }
          var q = db.transaction('meta').objectStore('meta').get('token'); q.onsuccess = function () { db.close(); ok((q.result && q.result.v) || ''); }; q.onerror = function () { db.close(); ok(''); }; };
      } catch (e) { ok(''); }
    });
  }
  function b64(t) { var b = new TextEncoder().encode(t), x = ''; for (var i = 0; i < b.length; i += 0x8000) x += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(x); }
  var subiendo = false;
  function subir(forzar) {
    if (subiendo || !navigator.onLine) return; var ahora = Date.now();
    if (!forzar && U.subido && ahora - U.subido < 30 * 60000) return;
    subiendo = true;
    llave().then(function (tk) {
      if (!tk) return;
      var mes = hoy().slice(0, 7), dias = {};
      Object.keys(U.dias).forEach(function (d) { if (d.slice(0, 7) === mes) dias[d] = U.dias[d]; });
      var ruta = 'uso/' + APP + '/' + mes + '-' + equipo + '.json', api = 'https://api.github.com/repos/handeress/Bitacora-datos/contents/' + ruta;
      var H = { 'Authorization': 'Bearer ' + tk, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      return fetchOrig(api, { headers: H, cache: 'no-store' }).then(function (r) { return r.status === 200 ? r.json().then(function (j) { return j.sha; }) : undefined; })
        .then(function (sha) {
          U.ultimaVersion = version(); var cuerpo = JSON.stringify({ app: APP, equipo: equipo, tipo: celular ? 'celular' : 'PC', version: version(), actualizado: new Date().toISOString(), dias: dias });
          return fetchOrig(api, { method: 'PUT', headers: H, body: JSON.stringify({ message: 'Uso ' + APP + ' ' + mes, content: b64(cuerpo), sha: sha }) });
        }).then(function (r) { if (r && r.ok) { U.subido = Date.now(); limpiar(); guardar(); } });
    }).catch(function () {}).then(function () { subiendo = false; });
  }
  // Se guardan solo los últimos 3 meses en el equipo
  function limpiar() { var lim = new Date(); lim.setMonth(lim.getMonth() - 3); var l = lim.toISOString().slice(0, 7); Object.keys(U.dias).forEach(function (d) { if (d.slice(0, 7) < l) delete U.dias[d]; }); }
  setInterval(function () { sumarTiempo(); guardar(); subir(false); }, 60000);
  // Apps sin rutas en el hash: data-pantallas="funcion:nombre,..." envuelve las funciones que pintan cada pantalla
  function ponerPantalla(n) { if (n === actual) return; sumarTiempo(); actual = n; guardar(); }
  window.addEventListener('load', function () {
    U.ultimaVersion = version(); guardar();
    var mapa = (s && s.dataset.pantallas) || '';
    mapa.split(',').forEach(function (par) { var f = par.split(':')[0].trim(), n = (par.split(':')[1] || f).trim();
      if (f && typeof window[f] === 'function') { var orig = window[f]; window[f] = function () { ponerPantalla(n); return orig.apply(this, arguments); }; } });
    if (mapa) actual = 'inicio';
    if (typeof window.toast === 'function') { var tst = window.toast; window.toast = function (t) {
      try { contar(dia().avisos, String(t).replace(/\d[\d.,]*/g, '#').replace(/["'«»][^"'«»]{0,80}["'«»]/g, '"…"').slice(0, 70), 30); guardar(); } catch (e) {} return tst.apply(this, arguments); }; }
    var ultItem = '';
    if (estado()) setInterval(function () { var e = estado(); if (!e) return; if (!mapa) ponerPantalla(pantallaS(e));
      var it = itemS(e); if (it && it !== ultItem) { contar(dia().abiertos, it, 60); guardar(); } ultItem = it; }, 1000);
    setTimeout(function () { subir(false); }, 8000);
  });
  window.uso = { pantalla: ponerPantalla, evento: function (n) { var d = dia(); d.clics['evento:' + String(n).slice(0, 30)] = (d.clics['evento:' + String(n).slice(0, 30)] || 0) + 1; guardar(); }, datos: function () { return U; }, subir: function () { return subir(true); } };
})();
