// Отрисовка схемы «как на скрине из лекции»: белый лист, чёрные линии по ГОСТ,
// элементы на своих местах, провода по тем же линиям, точки на развилках.
// Все координаты — в пикселях скриншота (см. layout в JSON миссии).
import { GATES } from '../sim/gates.js';

const NS = 'http://www.w3.org/2000/svg';
export const INV_R = 4.5; // радиус кружка инверсии

export function el(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

// Есть ли кружок инверсии на выходе k
export function outInverted(comp, k) {
  const gate = GATES[comp.type];
  if (comp.geo?.invOuts) return comp.geo.invOuts.includes(k);
  return !!gate.invert || (gate.outputs === 2 && k === 1);
}

// Вывод элемента с геометрией со скрина. Число — смещение по высоте от верхнего края
// (вход — на левой стороне, выход — на правой), пара [dx, dy] — точка относительно элемента.
export function geoPin(comp, kind, k) {
  const g = comp.geo;
  const spec = (kind === 'in' ? g.ins : g.outs)[k];
  if (Array.isArray(spec)) return { x: comp.x + spec[0], y: comp.y + spec[1] };
  if (kind === 'in') return { x: comp.x, y: comp.y + spec };
  // кружок инверсии: invR — радиус, invDx — где центр относительно правого края (по умолчанию снаружи)
  const r = g.invR ?? INV_R;
  return { x: comp.x + g.w + (outInverted(comp, k) ? (g.invDx ?? r) + r : 0), y: comp.y + spec };
}

// Подпись со скрина: «x_1» — индекс, «~Q» — черта сверху (инверсия), «*» — курсив целиком.
export function richText(parent, text, attrs) {
  const t = el('text', attrs, parent);
  const re = /(~?)([^_~\s]+?)(?:_([^\s~]+))?(?=\s|~|$)|(\s+)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[4]) { el('tspan', {}, t).textContent = m[4]; continue; }
    const main = el('tspan', m[1] ? { 'text-decoration': 'overline' } : {}, t);
    main.textContent = m[2];
    if (m[3]) {
      const sub = el('tspan', { dy: '0.3em', 'font-size': '72%' }, t);
      sub.textContent = m[3];
      el('tspan', { dy: '-0.3em' }, t).textContent = '​';
    }
  }
  return t;
}

// Линия по точкам; null в списке — разрыв (на скрине шина прервана многоточием)
export function pathOf(points) {
  let d = '', pen = false;
  for (const p of points) {
    if (!p) { pen = false; continue; }
    d += (pen ? ' L' : ' M') + p[0] + ',' + p[1];
    pen = true;
  }
  return d.trim();
}

// Рисунок поверх схемы, не участвующий в работе: подписи, пунктирные рамки, «…», номера рисунков
function drawDeco(parent, list, ox = 0, oy = 0) {
  for (const d of list || []) {
    if (d.t === 'text') {
      richText(parent, d.s, { x: ox + d.x, y: oy + d.y, class: 'deco-text' + (d.italic ? ' it' : '') + (d.sans ? ' sans' : '') + (d.bold ? ' b' : ''),
        style: `font-size:${d.fs || 14}px`, 'text-anchor': d.anchor || 'start' });
    } else if (d.t === 'line') {
      el('line', { x1: ox + d.x1, y1: oy + d.y1, x2: ox + d.x2, y2: oy + d.y2, class: 'deco-line' + (d.dash ? ' dash' : ''), style: d.w ? `stroke-width:${d.w}px` : undefined }, parent);
    } else if (d.t === 'path') {
      el('path', { d: d.d, transform: ox || oy ? `translate(${ox},${oy})` : undefined, class: 'deco-line' + (d.dash ? ' dash' : '') + (d.fill ? ' filled' : '') }, parent);
    } else if (d.t === 'rect') {
      el('rect', { x: ox + d.x, y: oy + d.y, width: d.w, height: d.h, class: 'deco-line' + (d.dash ? ' dash' : '') }, parent);
    } else if (d.t === 'dyn') { // треугольник динамического входа
      const s = d.s || 5;
      el('path', { d: `M${ox + d.x},${oy + d.y - s} L${ox + d.x + s * 1.2},${oy + d.y} L${ox + d.x},${oy + d.y + s}`, class: 'deco-line' }, parent);
    } else if (d.t === 'fix') { // исправление рисунка: красный пунктир
      el('path', { d: d.d, class: 'fix-ghost strong' }, parent);
    } else if (d.t === 'ring') { // кружок инверсии на входе
      el('circle', { cx: ox + d.x, cy: oy + d.y, r: d.r || 3, class: 'inv' }, parent);
    } else if (d.t === 'dot') {
      el('circle', { cx: ox + d.x, cy: oy + d.y, r: d.r || 3, class: 'dot' }, parent);
    }
  }
}

// ctx: { svg, circuit, layout, pins, sources, selected, selectedWire, pendingFrom, readOnly, hint }
export function renderGost(ctx) {
  const { svg, circuit, layout, pins, sources, selected, pendingFrom, readOnly } = ctx;
  svg.replaceChildren();
  svg.style.setProperty('--sw', layout.stroke || 1.5); // толщина линий как на скрине
  const byId = Object.fromEntries(circuit.components.map(c => [c.id, c]));
  const keyOf = (c) => c.slot || c.id;
  const plain = layout.plain || readOnly;

  if (layout.overlay && layout.showOverlay) {
    const o = layout.overlay;
    el('image', { href: o.src, x: o.x, y: o.y, width: o.w, height: o.h, class: 'overlay' }, svg);
  }
  drawDeco(svg, layout.decor);

  // Пустые места со скрина — пунктиром
  if (layout.showSlots !== false) {
    for (const s of layout.slots) {
      if (circuit.components.some(c => c.slot === s.id)) continue;
      // пустое место можно нажать — туда сразу встанет нужный элемент
      el('rect', { x: s.x, y: s.y, width: s.geo.w, height: s.geo.h, class: 'slot', 'data-slot': readOnly ? undefined : s.id }, svg);
      // подпись пустого места: буквы выводов столбиком, если место узкое и высокое
      const text = s.hint || GATES[s.type].label;
      const words = text.split(' ');
      const vertical = words.length > 1 && s.geo.h > s.geo.w * 1.2;
      const lines = vertical ? words : [text];
      const longest = Math.max(...lines.map(l => l.length));
      const fs = Math.min(18, (s.geo.h * 0.8) / lines.length, (s.geo.w * 0.85) / (longest * 0.62));
      const t = el('text', { x: s.x + s.geo.w / 2, y: s.y + s.geo.h / 2 - (lines.length - 1) * fs * 0.55 + fs * 0.35,
        class: 'slot-label', 'text-anchor': 'middle', style: `font-size:${fs}px` }, svg);
      lines.forEach((l, i) => { el('tspan', { x: s.x + s.geo.w / 2, dy: i ? fs * 1.1 : 0 }, t).textContent = l; });
    }
  }

  // Подсказка: следующий провод, который нужно провести
  // Линии-исправления (на скрине их нет, но без них схема не работает) — тонким пунктиром до подключения
  for (const r of layout.routes.filter(r => r.fix)) {
    el('path', { d: pathOf(r.points), class: 'fix-ghost' }, svg);
  }
  if (ctx.hint) {
    el('path', { d: pathOf(ctx.hint.points), class: 'hint-wire' }, svg);
  }

  const usedPins = new Set();
  circuit.wires.forEach((w, i) => {
    const [fromId, fromPin] = w.from.split('.');
    const [toId, toPin] = w.to.split('.');
    const a0 = byId[fromId], b0 = byId[toId];
    if (!a0 || !b0) return;
    usedPins.add(w.from); usedPins.add(w.to);
    const a = ctx.pinPosition(a0, 'out', Number(fromPin.slice(3)));
    const b = ctx.pinPosition(b0, 'in', Number(toPin.slice(2)));
    const r = layout.routes.find(r => r.from === `${keyOf(a0)}.${fromPin}` && r.to === `${keyOf(b0)}.${toPin}`);
    const d = r ? pathOf(r.points)
      : `M${a.x},${a.y} H${Math.round((a.x + b.x) / 2)} V${b.y} H${b.x}`;
    const on = pins[w.from] === 1 && !plain;
    // широкая невидимая линия под проводом — по тонкому проводу легко попасть мышью и пальцем
    if (!readOnly) el('path', { d, class: 'wire-hit', 'data-wire': i }, svg);
    el('path', { d, class: 'wire' + (on ? ' on' : '') + (r ? '' : ' offroute') + (r?.fix ? ' fix' : '') + (ctx.selectedWire === i ? ' sel' : '') }, svg);
    if (r?.dots) r.dots.forEach(([x, y]) => el('circle', { cx: x, cy: y, r: layout.dotR || 3, class: 'dot' + (on ? ' on' : '') }, svg));
  });

  for (const comp of circuit.components) {
    const gate = GATES[comp.type];
    const geo = comp.geo;
    const io = ['SWITCH', 'CLOCK', 'LED', 'HIGH', 'NSRC'].includes(comp.type);
    const g = el('g', { 'data-comp': comp.id,
      class: `comp comp-${comp.type.toLowerCase()}` + (selected === comp.id ? ' selected' : '') + (comp.locked ? ' locked' : '') + (io ? ' io' : '') }, svg);
    if (io) {
      const box = geo.box || [-4, -18, 30, 26];
      el('rect', { x: comp.x + box[0], y: comp.y + box[1], width: box[2], height: box[3], class: 'io-hit' }, g);
      if (geo.ghost) { // на скрине у этого входа нет подписи — показываем бледную подсказку только в игре
        if (!plain) richText(g, comp.label || comp.id, { x: comp.x, y: comp.y, class: 'io-ghost', style: `font-size:${geo.fs || 14}px`, 'text-anchor': geo.anchor || 'start' });
      } else richText(g, comp.label || comp.id, { x: comp.x, y: comp.y, class: 'io-label' + (geo.italic ? ' it' : '') + (geo.sans ? ' sans' : '') + (geo.normal ? ' n' : ''),
        style: `font-size:${geo.fs || 18}px`, 'text-anchor': geo.anchor || 'start' });
      if (!plain) {
        let v;
        if (comp.type === 'LED') {
          const w = circuit.wires.find(w => w.to === `${comp.id}.in0`);
          v = w ? (pins[w.from] ?? '?') : '?';
        } else v = comp.type === 'SWITCH' || comp.type === 'CLOCK' ? (sources[comp.id] ?? 0) : (pins[`${comp.id}.out0`] ?? '?');
        const vp = geo.v || [box[0] + box[2] + 2, box[1] + 8];
        el('text', { x: comp.x + vp[0], y: comp.y + vp[1], class: 'io-value v' + v }, g).textContent = v;
      }
    } else {
      el('rect', { x: comp.x, y: comp.y, width: geo.w, height: geo.h, class: 'body' }, g);
      if (geo.deco) drawDeco(g, geo.deco, comp.x, comp.y);
      else {
        el('text', { x: comp.x + (geo.labelDx ?? 8), y: comp.y + (geo.labelDy ?? 20), class: 'gate-label' + (geo.bold ? ' b' : '') + (geo.sans ? ' sans' : ''),
          style: `font-size:${geo.fs || 18}px` }, g).textContent = gate.label;
      }
    }
    const stub = readOnly ? 0 : 8;
    for (let k = 0; k < gate.inputs; k++) {
      const p = ctx.pinPosition(comp, 'in', k);
      const id = `${comp.id}.in${k}`;
      const free = !usedPins.has(id);
      if (free && !readOnly) {
        el('line', { x1: p.x - stub, x2: p.x, y1: p.y, y2: p.y, class: 'stub' }, g);
        el('circle', { cx: p.x - stub, cy: p.y, r: 3, class: 'pin pin-in' }, g);
      }
      if (!readOnly) el('circle', { cx: p.x - (free ? stub : 0), cy: p.y, r: 8, class: 'pin-hit', 'data-pin': id }, g);
    }
    for (let k = 0; k < gate.outputs; k++) {
      const p = ctx.pinPosition(comp, 'out', k);
      const id = `${comp.id}.out${k}`;
      if (!io && outInverted(comp, k)) {
        const r = geo.invR ?? INV_R;
        el('circle', { cx: p.x - r, cy: p.y, r, class: 'inv' }, g);
      }
      const show = (!usedPins.has(id) || pendingFrom === id) && !readOnly;
      const sx = io ? 0 : stub;
      if (show) {
        if (sx) el('line', { x1: p.x, x2: p.x + sx, y1: p.y, y2: p.y, class: 'stub' }, g);
        el('circle', { cx: p.x + sx, cy: p.y, r: 3, class: 'pin pin-out' + (pendingFrom === id ? ' pending' : '') }, g);
      }
      if (!readOnly) el('circle', { cx: p.x + (show ? sx : 0), cy: p.y, r: 8, class: 'pin-hit', 'data-pin': id }, g);
    }
  }
}
