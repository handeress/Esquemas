'use strict';
(() => {
  const VERSION = VERSION_APP; // se cambia en index.html
  const $ = id => document.getElementById(id);
  const bridge = window.EsquemasNative;
  const panels = new Map([[$('brand'), $('brand-menu')], [$('shapes'), $('shape-panel')], [$('palette'), $('style-panel')]]);
  const shapes = { circle: 'Círculo', square: 'Cuadrado', rect: 'Rectángulo', ellipse: 'Óvalo', triangle: 'Triángulo', diamond: 'Rombo' };
  const colors = [
    ['Grafito', '#202631'], ['Gris', '#78818f'], ['Blanco', '#ffffff'], ['Rojo', '#d93040'], ['Naranja', '#e77a12'], ['Amarillo', '#efc50a'],
    ['Verde', '#248250'], ['Turquesa', '#008b93'], ['Celeste', '#159acf'], ['Azul', '#3158cb'], ['Violeta', '#8450bc'], ['Fucsia', '#cc407b']
  ];
  let textPoint = null, cotaOp = null, previewURL = '', timer, busy = false;

  function hint(message, duration = 2250) {
    clearTimeout(timer);
    $('toast').hidden = !message;
    $('toast').textContent = message;
    if (message) timer = setTimeout(() => { $('toast').hidden = true; }, duration);
  }

  function closePanels(focus = false) {
    let closed = false;
    for (const [button, panel] of panels) {
      if (!panel.hidden) {
        panel.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (focus) button.focus();
        closed = true;
      }
    }
    return closed;
  }

  const board = new DrawingBoard($('stage'), {
    hint, dismiss: closePanels,
    history(undo, redo) { $('undo').disabled = !undo; $('redo').disabled = !redo; },
    zoom(k) { $('zoom-reset').hidden = k === 1; $('zoom-reset').textContent = Math.round(k * 100) + ' % · Ver todo'; },
    cota(op) { cotaOp = op; $('cota-entry').value = ''; $('cota-dialog').showModal(); $('cota-entry').focus(); },
    text(point) {
      textPoint = point;
      $('text-entry').value = '';
      $('text-entry').setCustomValidity('');
      $('text-dialog').showModal();
      $('text-entry').focus();
    }
  });

  function toolButton(label, key, value) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.setAttribute('aria-pressed', 'false');
    b.dataset[key] = value;
    return b;
  }

  let last = 'pen', inkColor = '#202631', markColor = '#efc50a';
  function selectTool(tool, explain = true) {
    closePanels();
    board.setTool(tool);
    document.querySelectorAll('[data-tool]').forEach(b => {
      const selected = b.dataset.tool === tool;
      b.setAttribute('aria-pressed', String(selected));
      b.classList.toggle('selected', selected);
    });
    const isShape = Object.prototype.hasOwnProperty.call(shapes, tool);
    $('shapes').classList.toggle('selected', isShape);
    $('shapes').setAttribute('aria-pressed', String(isShape));
    $('shape-icon').setAttribute('href', isShape ? '#i-' + tool : '#i-shapes');
    $('shape-label').textContent = isShape ? shapes[tool] : 'Figuras';
    // El resaltador arranca en amarillo; al volver a lo demás regresa el color que tenía
    if (tool === 'marker' && last !== 'marker') { inkColor = board.color; selectColor(markColor); }
    else if (tool !== 'marker' && last === 'marker') { markColor = board.color; selectColor(inkColor); }
    last = tool;
    if (!explain || tool === 'pen') hint('');
    else if (tool === 'text') hint('Toca el lienzo donde quieras escribir.');
    else if (tool === 'marker') hint('Resalta por encima, sin tapar.');
    else if (tool === 'cota') hint('Marca los dos extremos y escribe la medida.');
    else if (tool === 'erase') hint('Pasa el dedo sobre lo que quieras borrar.');
    else hint('Toca dos puntos o arrastra.');
  }

  for (const [key, name] of Object.entries(shapes)) {
    const b = toolButton(name, 'tool', key);
    b.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + key + '"/></svg>';
    b.append(document.createTextNode(name));
    $('shape-options').append(b);
  }
  document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => selectTool(b.dataset.tool)));

  function selectColor(value) {
    board.color = value;
    document.documentElement.style.setProperty('--ink', value);
    $('custom-color').value = value;
    document.querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === value)));
    board.preview();
  }
  for (const [name, value] of colors) {
    const b = toolButton(name, 'color', value);
    const dot = document.createElement('i');
    dot.style.background = value;
    b.append(dot);
    b.addEventListener('click', () => selectColor(value));
    $('swatches').append(b);
  }
  for (const width of [1.5, 3, 5, 9]) {
    const b = toolButton('Grosor ' + String(width).replace('.', ',') + ' px', 'weight', width);
    const line = document.createElement('i');
    line.style.height = width + 'px';
    b.append(line);
    b.setAttribute('aria-pressed', String(width === board.weight));
    b.addEventListener('click', () => {
      board.weight = width;
      document.querySelectorAll('[data-weight]').forEach(v => v.setAttribute('aria-pressed', String(v === b)));
      board.preview();
    });
    $('widths').append(b);
  }
  selectColor(board.color);
  $('custom-color').addEventListener('input', e => selectColor(e.target.value));

  for (const [b, panel] of panels) {
    b.addEventListener('click', () => {
      const open = panel.hidden;
      closePanels();
      if (open) {
        hint('');
        panel.hidden = false;
        b.setAttribute('aria-expanded', 'true');
      }
    });
  }
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#stage,.panel,#brand,#shapes,#palette')) closePanels();
  });
  $('undo').onclick = () => { board.undo(); hint(''); };
  $('redo').onclick = () => { board.redo(); hint(''); };
  $('gallery').onclick = () => { closePanels(); bridge ? bridge.chooseImage() : $('image-file').click(); };
  $('new-sheet').onclick = () => { if (document.body.classList.contains('adjusting')) adjustMode(false); board.clear(); selectTool('pen', false); hint('Lienzo en blanco.'); };
  function focusMode(on) {
    closePanels();
    document.body.classList.toggle('focus-mode', on);
    $('show-tools').hidden = !on;
    if (on) $('show-tools').focus({ preventScroll: true });
  }
  $('focus').onclick = () => focusMode(true);
  $('zoom-reset').onclick = () => board.resetView();

  // Cuadrícula: guía en pantalla (no sale en la imagen). Líneas, flechas, cotas y figuras se pegan a ella.
  const STEP = 20;
  function gridMode(on) {
    board.setGrid(on ? STEP : 0);
    $('guide').hidden = !on; $('grid').setAttribute('aria-pressed', String(on));
    const f = board.fit || 1; $('guide').style.backgroundSize = STEP * f + 'px ' + STEP * f + 'px';
    try { localStorage.setItem('esquemas_cuadricula', on ? '1' : ''); } catch { /* sin guardar */ }
  }
  $('grid').onclick = () => { const on = !board.grid; closePanels(); gridMode(on); hint(on ? 'Las líneas y figuras se pegan a la cuadrícula.' : ''); };
  new ResizeObserver(() => { if (board.grid) gridMode(true); }).observe($('stage'));
  try { if (localStorage.getItem('esquemas_cuadricula')) gridMode(true); } catch { /* sin guardar */ }

  $('cota-form').onsubmit = e => {
    e.preventDefault();
    if (cotaOp) board.addCota(cotaOp, $('cota-entry').value, Number($('cota-size').value));
    cotaOp = null; $('cota-dialog').close();
  };
  $('cota-dialog').addEventListener('close', () => { cotaOp = null; });

  // Pedir cambios de la app. En el APK la llave se pega una vez; en el navegador es la de la Bitácora.
  const S1 = window.Solicitudes;
  if (S1) { $('pedir').innerHTML = S1.boton(); const b = $('pedir').querySelector('button'); b.append(document.createTextNode('Pedir cambios')); b.addEventListener('click', () => closePanels(), true); }
  $('key').onclick = () => { closePanels(); $('key-entry').value = ''; $('key-dialog').showModal(); };
  $('key-form').onsubmit = e => {
    e.preventDefault(); const v = $('key-entry').value.trim(); if (!v) return;
    const q = indexedDB.open('bitacora', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('meta');
    q.onerror = () => hint('No se pudo guardar la llave.');
    q.onsuccess = () => { const t = q.result.transaction('meta', 'readwrite'); t.objectStore('meta').put({ v }, 'token'); t.oncomplete = () => { q.result.close(); $('key-dialog').close(); hint('Llave guardada.'); if (S1) S1.sync(); }; };
  };
  if (bridge) $('key').hidden = false;

  function adjustMode(on) {
    closePanels();
    if (on && !board.startAdjust()) { hint('No hay imagen pegada.'); return; }
    if (!on) board.endAdjust();
    $('adjust-bar').hidden = !on;
    document.body.classList.toggle('adjusting', on);
    hint('');
  }
  $('adjust-image').onclick = () => adjustMode(true);
  $('adjust-done').onclick = () => { adjustMode(false); hint('Imagen lista. Puedes dibujar encima.'); };
  $('zoom-in').onclick = () => board.zoomImage(1.1);
  $('zoom-out').onclick = () => board.zoomImage(1 / 1.1);
  $('brand').addEventListener('click', () => { $('adjust-image').hidden = !board.lastImage(); });
  $('version').textContent = 'Versión ' + VERSION + (bridge ? ' · Android' : '');
  $('show-tools').onclick = () => focusMode(false);

  $('text-entry').oninput = () => $('text-entry').setCustomValidity('');
  $('text-form').onsubmit = e => {
    e.preventDefault();
    const value = $('text-entry').value;
    if (!board.addText(value, textPoint, Number($('font-size').value))) {
      $('text-entry').setCustomValidity(value.trim() ? 'Usa un tamaño menor o acorta el texto para que quepa.' : 'Escribe el texto que quieras insertar.');
      $('text-entry').reportValidity();
      return;
    }
    $('text-dialog').close();
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  function pasteFallback(message) {
    $('paste-note').textContent = message;
    if (!$('paste-dialog').open) $('paste-dialog').showModal();
  }
  async function insertBlob(blob) {
    try {
      board.cancelPending();
      await board.addImage(blob);
      if ($('paste-dialog').open) $('paste-dialog').close();
      selectTool('pen', false);
      adjustMode(true);
    } catch {
      pasteFallback('No se pudo abrir esa imagen. Puedes elegir otra desde la galería.');
    }
  }
  async function paste() {
    closePanels();
    if (bridge) { bridge.pasteImage(); return; }
    if (navigator.clipboard && navigator.clipboard.read) {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find(t => t.startsWith('image/'));
          if (type) { await insertBlob(await item.getType(type)); return; }
        }
        pasteFallback('El portapapeles no contiene una imagen. Copia una foto o elige una de la galería.');
        return;
      } catch { /* El pegado del sistema sigue disponible. */ }
    }
    pasteFallback('Mantén pulsado el recuadro y elige Pegar. En el computador también puedes usar Ctrl+V.');
  }
  $('paste').onclick = paste;
  $('choose-image').onclick = () => bridge ? bridge.chooseImage() : $('image-file').click();
  $('image-file').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) insertBlob(file);
  };
  document.addEventListener('paste', e => {
    if ($('text-dialog').open || $('image-dialog').open) return;
    const data = e.clipboardData;
    const item = Array.from((data && data.items) || []).find(v => v.kind === 'file' && v.type.startsWith('image/'));
    const file = (item && item.getAsFile()) || Array.from((data && data.files) || []).find(v => v.type.startsWith('image/'));
    if (file) {
      e.preventDefault();
      insertBlob(file);
    } else if (e.target === $('paste-target')) {
      e.preventDefault();
      pasteFallback('No se encontró una imagen. Prueba con Elegir de la galería.');
    }
  });

  function pngName() {
    const d = new Date();
    const part = n => String(n).padStart(2, '0');
    return 'Esquema-' + d.getFullYear() + part(d.getMonth()+1) + part(d.getDate()) + '-' +
      part(d.getHours()) + part(d.getMinutes()) + part(d.getSeconds()) + '-' + String(d.getMilliseconds()).padStart(3, '0') + '.png';
  }

  function setBusy(on) {
    busy = on;
    $('save').disabled = on;
    $('capture').disabled = on;
    $('share').disabled = on;
  }

  function asBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function showExport(blob, message) {
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = URL.createObjectURL(blob);
    $('image-note').textContent = message;
    $('export-preview').src = previewURL;
    $('download').href = previewURL;
    $('download').download = pngName();
    if (!$('image-dialog').open) $('image-dialog').showModal();
  }
  $('image-dialog').addEventListener('close', () => {
    $('export-preview').removeAttribute('src');
    $('download').removeAttribute('href');
    URL.revokeObjectURL(previewURL);
    previewURL = '';
  });

  async function exportImage(mode) {
    if (busy) return;
    closePanels();
    setBusy(true);
    let awaitingNative = false;
    try {
      const png = board.png();
      if (bridge) {
        bridge.exportPng(mode, await asBase64(await png));
        awaitingNative = true;
      } else if (mode === 'share') {
        const blob = await png, file = new File([blob], pngName(), { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file] }); return; }
          catch (e) { if (e.name === 'AbortError') return; }
        }
        showExport(blob, 'Este navegador no deja compartir directo: descarga la imagen o mantenla pulsada.');
      } else if (mode === 'copy') {
        try {
          if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) throw new Error();
          // Entrega la promesa en el mismo gesto que pulsó Capturar.
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          hint('Captura copiada al portapapeles.');
        } catch {
          showExport(await png, 'Mantén pulsada la imagen y elige Copiar imagen. En el computador usa el clic derecho.');
        }
      } else {
        const blob = await png;
        const name = pngName();
        const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (apple) {
          const file = new File([blob], name, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file] }); return; }
            catch (e) { if (e.name === 'AbortError') return; }
          }
          showExport(blob, 'Mantén pulsada la imagen para guardarla en Fotos.');
        } else {
          const a = document.createElement('a');
          const url = URL.createObjectURL(blob);
          a.href = url;
          a.download = name;
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          hint('Descarga del PNG iniciada.');
        }
      }
    } catch {
      hint('No se pudo exportar el lienzo. Vuelve a intentarlo.', 3500);
    } finally {
      if (!awaitingNative) setBusy(false);
    }
  }

  $('share').onclick = () => exportImage('share');
  $('capture').onclick = () => exportImage('copy');
  $('save').onclick = () => exportImage('save');

  window.onEsquemasEvent = async (type, value) => {
    if (type === 'image') {
      try {
        const res = await fetch('./import/' + encodeURIComponent(value));
        if (!res.ok) throw new Error();
        await insertBlob(await res.blob());
      } catch { pasteFallback('No se pudo leer esa imagen. Puedes elegirla de la galería.'); }
    } else if (type === 'empty') {
      pasteFallback('El portapapeles no contiene una imagen que se pueda abrir. Copia una foto o elige una de la galería.');
    } else {
      setBusy(false);
      hint(value || '', 3000);
    }
  };

  window.closeEsquemasOverlay = () => {
    const sol = document.getElementById('solV');
    if (sol && !sol.hidden) { history.back(); return true; }
    const dialog = document.querySelector('dialog[open]');
    if (dialog) { dialog.close(); return true; }
    if (closePanels(true) || board.cancelPending()) { hint(''); return true; }
    if (document.body.classList.contains('adjusting')) { adjustMode(false); return true; }
    if (document.body.classList.contains('focus-mode')) { focusMode(false); return true; }
    if (board.view.k !== 1) { board.resetView(); return true; }
    return false;
  };

  if (!bridge) {
    // Atrás del celular: primero cierra lo que esté abierto; con todo cerrado, sale de la app.
    history.replaceState({ esquemas: 'base' }, '');
    history.pushState({ esquemas: 'guarda' }, '');
    window.addEventListener('popstate', () => {
      if (window.closeEsquemasOverlay()) history.pushState({ esquemas: 'guarda' }, '');
      else history.back();
    });
    let installPrompt = null;
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      installPrompt = e;
      $('install-bar').hidden = false;
    });
    $('install').onclick = async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => {});
      installPrompt = null;
      $('install-bar').hidden = true;
    };
    window.addEventListener('appinstalled', () => { $('install-bar').hidden = true; });
  }
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.isComposing) return;
    if (e.key === 'Escape') { window.closeEsquemasOverlay(); return; }
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) board.redo(); else board.undo();
      hint('');
    }
  });
  if (!bridge && 'serviceWorker' in navigator && /^(https?:)$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
})();
