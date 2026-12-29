'use strict';

class DrawingBoard {
  constructor(stage, callbacks) {
    this.stage = stage;
    this.sheet = stage.querySelector('#sheet');
    this.canvas = stage.querySelector('#canvas');
    this.ink = stage.querySelector('#ink');
    this.base = this.canvas.getContext('2d', { alpha: false });
    this.overlay = this.ink.getContext('2d');
    this.callbacks = callbacks;
    this.history = [];
    this.position = 0;
    this.tool = 'pen';
    this.color = '#202631';
    this.weight = 3;
    this.locked = false;
    this.gesture = null;
    this.anchor = null;
    this.seq = 0;
    this.erasing = null;
    this.adjust = null;
    this.grid = 0;            // 0 = sin cuadrícula; si no, el paso en px del lienzo
    this.view = { k: 1, x: 0, y: 0 };
    this.touches = new Map(); // dedos sobre el lienzo, para acercar con dos
    this.pinch = null;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(stage);
    this.ink.addEventListener('pointerdown', e => this.down(e));
    this.ink.addEventListener('pointermove', e => this.move(e));
    this.ink.addEventListener('pointerup', e => this.up(e));
    for (const event of ['pointercancel', 'lostpointercapture']) {
      this.ink.addEventListener(event, e => {
        this.touches.delete(e.pointerId); if (this.touches.size < 2) this.pinch = null;
        if (this.adjust) { this.adjust.pointers.delete(e.pointerId); if (this.adjust.pointers.size) this.adjustSnapshot(); return; }
        if (this.gesture && this.gesture.id === e.pointerId) this.cancelGesture();
      });
    }
    this.ink.addEventListener('contextmenu', e => e.preventDefault());
    this.stage.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
  }

  resize() {
    const sw = this.stage.clientWidth, sh = this.stage.clientHeight;
    if (!sw || !sh) return;
    if (!this.locked) {
      this.width = sw;
      this.height = sh;
    }
    const fit = Math.min(sw / this.width, sh / this.height);
    this.fit = fit;
    this.sheet.style.width = (this.width * fit) + 'px';
    this.sheet.style.height = (this.height * fit) + 'px';
    this.stage.classList.toggle('fitted', sw - this.width * fit > 2 || sh - this.height * fit > 2);
    const resolution = Math.min(Math.max(2, devicePixelRatio || 1), 3,
      4096 / Math.max(this.width, this.height), Math.sqrt(8000000 / (this.width * this.height)));
    const w = Math.max(1, Math.round(this.width * resolution));
    const h = Math.max(1, Math.round(this.height * resolution));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      for (const layer of [this.canvas, this.ink]) {
        layer.width = w;
        layer.height = h;
      }
      for (const ctx of [this.base, this.overlay]) {
        ctx.setTransform(w / this.width, 0, 0, h / this.height, 0, 0);
      }
      this.redraw();
      this.preview();
    }
  }

  // ----- Acercar: solo cambia lo que se ve; el dibujo y lo que se exporta quedan iguales.
  applyView() {
    const v = this.view, w = this.sheet.offsetWidth, h = this.sheet.offsetHeight, m = 60;
    v.k = Math.max(1, Math.min(8, v.k));
    if (v.k <= 1.02) { v.k = 1; v.x = v.y = 0; }
    else { v.x = Math.max(m - w * v.k, Math.min(w - m, v.x)); v.y = Math.max(m - h * v.k, Math.min(h - m, v.y)); }
    this.sheet.style.transform = v.k === 1 ? '' : 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.k + ')';
    if (this.callbacks.zoom) this.callbacks.zoom(v.k);
    this.preview();
  }

  // Esquina de la hoja en pantalla, sin la vista
  origin() { const r = this.sheet.getBoundingClientRect(), v = this.view; return { x: r.left - v.x, y: r.top - v.y }; }

  zoomAt(cx, cy, f) {
    const o = this.origin(), v = this.view, k = Math.max(1, Math.min(8, v.k * f)), px = cx - o.x, py = cy - o.y;
    v.x = px - (px - v.x) * k / v.k; v.y = py - (py - v.y) * k / v.k; v.k = k; this.applyView();
  }

  resetView() { this.view = { k: 1, x: 0, y: 0 }; this.applyView(); }

  startPinch() {
    const [a, b] = [...this.touches.values()], o = this.origin(), v = this.view, cx = (a.x + b.x) / 2 - o.x, cy = (a.y + b.y) / 2 - o.y;
    this.pinch = { o, d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), k: v.k, px: (cx - v.x) / v.k, py: (cy - v.y) / v.k };
  }

  movePinch() {
    const [a, b] = [...this.touches.values()], p = this.pinch, v = this.view;
    v.k = Math.max(1, Math.min(8, p.k * Math.hypot(a.x - b.x, a.y - b.y) / p.d));
    v.x = (a.x + b.x) / 2 - p.o.x - p.px * v.k; v.y = (a.y + b.y) / 2 - p.o.y - p.py * v.k; this.applyView();
  }

  setGrid(step) { this.grid = step; }
  snaps() { return this.grid && !['pen', 'marker', 'erase', 'text'].includes(this.tool); }
  snap(p) { const g = this.grid; return { x: Math.min(this.width, Math.round(p.x / g) * g), y: Math.min(this.height, Math.round(p.y / g) * g) }; }

  point(e) {
    const r = this.ink.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(this.width, (e.clientX - r.left) * this.width / r.width)),
      y: Math.max(0, Math.min(this.height, (e.clientY - r.top) * this.height / r.height))
    };
  }

  state() {
    this.callbacks.history(!!this.anchor || this.position > 0, this.position < this.history.length);
  }

  setTool(tool) {
    this.endAdjust();
    this.cancelGesture();
    this.anchor = null;
    this.tool = tool;
    this.ink.style.cursor = tool === 'text' ? 'text' : 'crosshair';
    this.preview();
    this.state();
  }

  down(e) {
    if (this.adjust) { this.adjustDown(e); return; }
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2) { e.preventDefault(); this.cancelGesture(); this.ink.setPointerCapture(e.pointerId); this.startPinch(); return; }
      if (this.touches.size > 2) return;
    }
    if (!e.isPrimary || e.button !== 0 || this.gesture || this.callbacks.dismiss()) return;
    e.preventDefault();
    const point = this.snaps() ? this.snap(this.point(e)) : this.point(e);
    this.locked = true;
    this.ink.setPointerCapture(e.pointerId);
    this.gesture = {
      id: e.pointerId, start: point, end: point, clientX: e.clientX, clientY: e.clientY,
      moved: false, points: this.tool === 'pen' || this.tool === 'marker' ? [point] : null
    };
    if (this.tool === 'erase') { this.erasing = new Set(); this.eraseAt(point); }
    this.preview();
  }

  appendPoints(e) {
    const g = this.gesture;
    const samples = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const points = samples.length ? [...samples, e] : [e];
    this.strokeStyle(this.overlay, this.color, this.weight);
    this.overlay.beginPath();
    this.overlay.moveTo(g.end.x, g.end.y);
    for (const sample of points) {
      const p = this.point(sample);
      if (p.x === g.end.x && p.y === g.end.y) continue;
      g.points.push(p);
      this.overlay.lineTo(p.x, p.y);
      g.end = p;
    }
    if (this.tool === 'marker') this.preview(); else this.overlay.stroke();
  }

  updateGesture(e) {
    const g = this.gesture;
    if (Math.hypot(e.clientX - g.clientX, e.clientY - g.clientY) >= 5) g.moved = true;
    if (this.tool === 'erase') {
      const samples = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const s of (samples.length ? [...samples, e] : [e])) this.eraseAt(this.point(s));
      g.end = this.point(e);
    } else if (g.points) this.appendPoints(e);
    else g.end = this.snaps() ? this.snap(this.point(e)) : this.point(e);
  }

  move(e) {
    if (this.adjust) { this.adjustMove(e); return; }
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) { if (this.touches.size >= 2) this.movePinch(); return; }
    if (this.gesture && this.gesture.id === e.pointerId) {
      this.updateGesture(e);
      if (!this.gesture.points) this.preview();
    } else if (!this.gesture && this.anchor && e.isPrimary && e.pointerType !== 'touch') {
      this.preview(this.point(e));
    }
  }

  up(e) {
    if (this.adjust) { this.adjustUp(e); return; }
    this.touches.delete(e.pointerId);
    if (this.pinch) { if (this.touches.size < 2) this.pinch = null; return; }
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    this.updateGesture(e);
    this.gesture = null;
    if (this.ink.hasPointerCapture(e.pointerId)) this.ink.releasePointerCapture(e.pointerId);
    if (this.tool === 'text') {
      this.callbacks.text(g.end);
    } else if (this.tool === 'erase') {
      const targets = [...this.erasing];
      this.erasing = null;
      if (targets.length) this.commit({ kind: 'erase', targets });
      else this.redraw();
      this.preview();
    } else if (g.points) {
      this.commit({ kind: this.tool, points: g.points, color: this.color, weight: this.weight });
    } else if (!this.anchor && !g.moved) {
      this.anchor = g.start;
      this.callbacks.hint('Toca el punto final.');
    } else {
      const a = this.anchor || g.start;
      this.anchor = null;
      this.callbacks.hint('');
      if (Math.hypot(g.end.x - a.x, g.end.y - a.y) > 0.5) {
        if (this.tool === 'cota') this.callbacks.cota(this.geometry(a, g.end)); else this.commit(this.geometry(a, g.end));
      }
    }
    this.preview();
    this.state();
  }

  cancelGesture() {
    const g = this.gesture;
    this.gesture = null;
    if (this.erasing) { this.erasing = null; this.redraw(); }
    if (g && this.ink.hasPointerCapture(g.id)) this.ink.releasePointerCapture(g.id);
    this.preview();
  }

  cancelPending() {
    if (!this.gesture && !this.anchor) return false;
    this.anchor = null;
    this.cancelGesture();
    this.state();
    return true;
  }

  geometry(a, b) {
    return { kind: this.tool, a, b, weight: this.weight, color: this.color };
  }

  preview(hover) {
    if (!this.width) return;
    this.overlay.clearRect(0, 0, this.width, this.height);
    const g = this.gesture;
    if (g && g.points) {
      if (this.tool === 'marker') this.overlay.clearRect(0, 0, this.width, this.height);
      this.paint(this.overlay, { kind: this.tool, points: g.points, color: this.color, weight: this.weight });
      return;
    }
    if (this.tool === 'text') return;
    if (this.tool === 'erase') {
      if (g) {
        this.overlay.beginPath();
        this.overlay.arc(g.end.x, g.end.y, this.eraseRadius(), 0, 2 * Math.PI);
        this.strokeStyle(this.overlay, '#c2410c', 1.5);
        this.overlay.stroke();
      }
      return;
    }
    const a = this.anchor || (g && g.start);
    if (!a) return;
    const b = hover || (g && g.end);
    if (b) this.paint(this.overlay, this.geometry(a, b));
    this.overlay.beginPath();
    this.overlay.arc(a.x, a.y, 5, 0, 2 * Math.PI);
    this.overlay.fillStyle = 'white';
    this.overlay.fill();
    this.strokeStyle(this.overlay, '#354fcf', 1.5);
    this.overlay.stroke();
  }

  strokeStyle(ctx, color, weight) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = weight;
  }

  bounds(op) {
    let dx = op.b.x - op.a.x, dy = op.b.y - op.a.y;
    if (op.kind === 'square' || op.kind === 'circle') {
      const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
      const side = Math.min(Math.max(Math.abs(dx), Math.abs(dy)),
        sx > 0 ? this.width - op.a.x : op.a.x, sy > 0 ? this.height - op.a.y : op.a.y);
      dx = sx * side;
      dy = sy * side;
    }
    return { x: op.a.x + Math.min(0, dx), y: op.a.y + Math.min(0, dy), w: Math.abs(dx), h: Math.abs(dy) };
  }

  paint(ctx, op) {
    if (op.kind === 'image') {
      ctx.drawImage(op.bitmap, op.x, op.y, op.w, op.h);
      return;
    }
    if (op.kind === 'text') {
      ctx.font = this.font(op.size);
      ctx.fillStyle = op.color;
      ctx.textBaseline = 'top';
      op.lines.forEach((line, i) => ctx.fillText(line, op.x, op.y + i * op.size * 1.24));
      return;
    }
    if (op.kind === 'marker') {
      // Resaltador: ancho y transparente, sin tapar lo de abajo
      ctx.save();
      ctx.globalAlpha = .4;
      if (ctx === this.base) ctx.globalCompositeOperation = 'multiply';
      this.paint(ctx, { kind: 'pen', points: op.points, color: op.color, weight: this.markerWidth(op.weight) });
      ctx.restore();
      return;
    }
    if (op.kind === 'cota') { this.paintCota(ctx, op); return; }
    this.strokeStyle(ctx, op.color, op.weight);
    ctx.beginPath();
    if (op.kind === 'pen') {
      const [first, ...rest] = op.points;
      if (!rest.length) {
        ctx.arc(first.x, first.y, op.weight / 2, 0, 2 * Math.PI);
        ctx.fill();
        return;
      }
      ctx.moveTo(first.x, first.y);
      for (const p of rest) ctx.lineTo(p.x, p.y);
    } else if (op.kind === 'line' || op.kind === 'arrow') {
      const { a, b } = op;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (op.kind === 'arrow') {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const head = Math.min(Math.max(11, op.weight * 3.5), Math.hypot(b.x - a.x, b.y - a.y) * .44);
        for (const turn of [-.52, .52]) {
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - head * Math.cos(angle + turn), b.y - head * Math.sin(angle + turn));
        }
      }
    } else {
      const { x, y, w, h } = this.bounds(op);
      if (op.kind === 'circle' || op.kind === 'ellipse') ctx.ellipse(x + w/2, y + h/2, w/2, h/2, 0, 0, 2 * Math.PI);
      else if (op.kind === 'triangle') {
        ctx.moveTo(x + w/2, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
      } else if (op.kind === 'diamond') {
        ctx.moveTo(x + w/2, y); ctx.lineTo(x + w, y + h/2); ctx.lineTo(x + w/2, y + h); ctx.lineTo(x, y + h/2); ctx.closePath();
      } else ctx.rect(x, y, w, h);
    }
    ctx.stroke();
  }

  markerWidth(w) { return 10 + w * 3; }

  // Cota: línea con remates a 45° y la medida encima, girada para leerse siempre derecha
  paintCota(ctx, op) {
    const { a, b } = op, w = Math.min(op.weight, 3), len = Math.hypot(b.x - a.x, b.y - a.y);
    let ang = Math.atan2(b.y - a.y, b.x - a.x);
    const nx = -Math.sin(ang), ny = Math.cos(ang), t = 7 + w, s = 5 + w;
    this.strokeStyle(ctx, op.color, w);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    for (const p of [a, b]) {
      ctx.moveTo(p.x - nx * t, p.y - ny * t); ctx.lineTo(p.x + nx * t, p.y + ny * t);
      const c = Math.cos(ang - Math.PI / 4) * s, d = Math.sin(ang - Math.PI / 4) * s;
      ctx.moveTo(p.x - c, p.y - d); ctx.lineTo(p.x + c, p.y + d);
    }
    ctx.stroke();
    if (!op.text) return;
    if (ang > Math.PI / 2 + .01 || ang <= -Math.PI / 2 + .01) ang += Math.PI;
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2); ctx.rotate(ang);
    ctx.font = '600 ' + op.size + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const y = -(w / 2 + 6), x = 0;
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'white'; ctx.strokeText(op.text, x, y);
    ctx.fillStyle = op.color; ctx.fillText(op.text, x, y);
    ctx.restore();
  }

  addCota(op, text, size) { this.commit(Object.assign({}, op, { text: text.trim(), size })); this.preview(); this.state(); }

  redraw() {
    this.base.fillStyle = 'white';
    this.base.fillRect(0, 0, this.width, this.height);
    let first = this.position;
    while (first > 0 && this.history[first - 1].kind !== 'clear') first--;
    const hidden = this.hiddenIds();
    // Las fotos forman el fondo incluso si se pegan después de un trazo.
    for (const images of [true, false]) {
      for (let i = first; i < this.position; i++) {
        const op = this.history[i];
        if (op.kind === 'clear' || op.kind === 'erase' || hidden.has(op.id)) continue;
        if ((op.kind === 'image') === images) this.paint(this.base, op);
      }
    }
  }

  hiddenIds() {
    const hidden = new Set(this.erasing || []);
    for (let i = 0; i < this.position; i++) {
      const op = this.history[i];
      if (op.kind === 'erase') op.targets.forEach(id => hidden.add(id));
    }
    return hidden;
  }

  visibleOps() {
    let first = this.position;
    while (first > 0 && this.history[first - 1].kind !== 'clear') first--;
    const hidden = this.hiddenIds();
    return this.history.slice(first, this.position).filter(op => op.id && !hidden.has(op.id) &&
      op.kind !== 'erase' && op.kind !== 'clear');
  }

  eraseRadius() { return 12 / Math.sqrt(this.view.k); }

  outline(op) {
    if (op.kind === 'pen' || op.kind === 'marker') return op.points;
    if (op.kind === 'line' || op.kind === 'arrow' || op.kind === 'cota') return [op.a, op.b];
    const { x, y, w, h } = this.bounds(op);
    if (op.kind === 'circle' || op.kind === 'ellipse') {
      const pts = [];
      for (let i = 0; i <= 36; i++) {
        const t = i / 36 * 2 * Math.PI;
        pts.push({ x: x + w/2 + w/2 * Math.cos(t), y: y + h/2 + h/2 * Math.sin(t) });
      }
      return pts;
    }
    if (op.kind === 'triangle') return [{x: x+w/2, y}, {x: x+w, y: y+h}, {x, y: y+h}, {x: x+w/2, y}];
    if (op.kind === 'diamond') return [{x: x+w/2, y}, {x: x+w, y: y+h/2}, {x: x+w/2, y: y+h}, {x, y: y+h/2}, {x: x+w/2, y}];
    return [{x, y}, {x: x+w, y}, {x: x+w, y: y+h}, {x, y: y+h}, {x, y}];
  }

  hits(op, p) {
    const r = this.eraseRadius() + (op.kind === 'marker' ? this.markerWidth(op.weight) : op.weight || 0) / 2;
    if (op.kind === 'text') {
      this.base.font = this.font(op.size);
      const w = Math.max(...op.lines.map(l => this.base.measureText(l).width));
      const h = op.size * (1 + (op.lines.length - 1) * 1.24);
      return p.x >= op.x - r && p.x <= op.x + w + r && p.y >= op.y - r && p.y <= op.y + h + r;
    }
    if (op.kind === 'image') return false;
    const pts = this.outline(op);
    if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= r;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i-1], b = pts[i];
      const dx = b.x - a.x, dy = b.y - a.y, len = dx*dx + dy*dy;
      const t = len ? Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.y-a.y)*dy) / len)) : 0;
      if (Math.hypot(p.x - a.x - t*dx, p.y - a.y - t*dy) <= r) return true;
    }
    return false;
  }

  eraseAt(p) {
    let changed = false;
    for (const op of this.visibleOps()) {
      if (!this.erasing.has(op.id) && this.hits(op, p)) { this.erasing.add(op.id); changed = true; }
    }
    if (changed) this.redraw();
  }

  lastImage() {
    const ops = this.visibleOps().filter(op => op.kind === 'image');
    return ops[ops.length - 1] || null;
  }

  startAdjust() {
    const op = this.lastImage();
    if (!op) return false;
    this.cancelPending();
    this.adjust = { op, pointers: new Map(), start: null };
    this.ink.style.cursor = 'move';
    return true;
  }

  endAdjust() {
    if (!this.adjust) return false;
    this.adjust = null;
    this.ink.style.cursor = 'crosshair';
    this.redraw();
    return true;
  }

  adjustSnapshot() {
    const a = this.adjust, pts = [...a.pointers.values()];
    const c = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0];
    const d = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    a.start = { c, d, x: a.op.x, y: a.op.y, w: a.op.w, h: a.op.h };
  }

  adjustDown(e) {
    e.preventDefault();
    this.ink.setPointerCapture(e.pointerId);
    this.adjust.pointers.set(e.pointerId, this.point(e));
    this.adjustSnapshot();
  }

  adjustMove(e) {
    const a = this.adjust;
    if (!a.pointers.has(e.pointerId)) return;
    a.pointers.set(e.pointerId, this.point(e));
    const pts = [...a.pointers.values()], s = a.start;
    const c = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0];
    let k = 1;
    if (pts.length > 1 && s.d > 10) k = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / s.d;
    k = Math.max(.1, Math.min(10, k));
    const op = a.op;
    op.w = s.w * k; op.h = s.h * k;
    op.x = c.x - (s.c.x - s.x) * k;
    op.y = c.y - (s.c.y - s.y) * k;
    this.redraw();
  }

  adjustUp(e) {
    if (this.ink.hasPointerCapture(e.pointerId)) this.ink.releasePointerCapture(e.pointerId);
    this.adjust.pointers.delete(e.pointerId);
    if (this.adjust.pointers.size) this.adjustSnapshot();
  }

  zoomImage(k) {
    const op = this.adjust && this.adjust.op;
    if (!op) return;
    const cx = op.x + op.w / 2, cy = op.y + op.h / 2;
    op.w *= k; op.h *= k; op.x = cx - op.w / 2; op.y = cy - op.h / 2;
    this.redraw();
  }

  commit(op) {
    this.locked = true;
    this.history.splice(this.position);
    op.id = ++this.seq;
    this.history.push(op);
    this.position++;
    if (op.kind === 'image' || op.kind === 'clear' || op.kind === 'erase') this.redraw();
    else this.paint(this.base, op);
    this.state();
  }

  undo() {
    if (this.endAdjust() || this.cancelPending() || !this.position) return;
    this.position--;
    this.redraw();
    this.state();
  }

  redo() {
    this.endAdjust();
    this.cancelPending();
    if (this.position >= this.history.length) return;
    this.position++;
    this.redraw();
    this.state();
  }

  clear() {
    this.cancelPending();
    if (this.position && this.history[this.position - 1].kind !== 'clear') this.commit({ kind: 'clear' });
  }

  font(size) { return size + 'px sans-serif'; }

  addText(value, point, size) {
    if (!value.trim()) return false;
    this.base.font = this.font(size);
    const measure = s => this.base.measureText(s).width;
    const maxWidth = Math.max(1, this.width - 6);
    const lines = [];
    for (const paragraph of value.trim().split(/\r?\n/)) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const trial = line ? line + ' ' + word : word;
        if (measure(trial) <= maxWidth) { line = trial; continue; }
        if (line) lines.push(line);
        line = '';
        for (const letter of word) {
          if (line && measure(line + letter) > maxWidth) { lines.push(line); line = ''; }
          line += letter;
        }
      }
      lines.push(line);
    }
    const h = size * (1 + (lines.length - 1) * 1.24);
    if (h > this.height - 4) return false;
    const w = Math.max(...lines.map(measure));
    const x = Math.max(2, Math.min(point.x, this.width - w - 3));
    const y = Math.max(2, Math.min(point.y, this.height - h - 3));
    this.commit({ kind: 'text', lines, x, y, size, color: this.color });
    return true;
  }

  async addImage(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w0 = img.naturalWidth, h0 = img.naturalHeight;
      if (!w0 || !h0) throw new Error('Imagen vacía');
      const fit = Math.min(this.width / w0, this.height / h0);
      const w = w0 * fit, h = h0 * fit;
      // Conserva los píxeles que el PNG del lienzo podrá mostrar.
      const scale = Math.min(1, fit * this.canvas.width / this.width);
      const bitmap = document.createElement('canvas');
      bitmap.width = Math.max(1, Math.round(w0 * scale));
      bitmap.height = Math.max(1, Math.round(h0 * scale));
      const ctx = bitmap.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, bitmap.width, bitmap.height);
      this.commit({ kind: 'image', bitmap, w, h, x: (this.width-w)/2, y: (this.height-h)/2 });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  png() {
    return new Promise((resolve, reject) => this.canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('No se pudo generar el PNG')), 'image/png'));
  }
}
