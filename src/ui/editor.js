import { GATES } from '../sim/gates.js';
import { renderGost, geoPin } from './gost.js';

const NS = 'http://www.w3.org/2000/svg';
const BOX_W = 60;   // ширина элемента
const PIN_STEP = 24; // расстояние между выводами
const GRID = 10;     // шаг сетки для привязки

// Есть ли кружок инверсии на выходе k (NOT, NAND, NOR, XNOR и выход /Q триггера)
const hasInv = (gate, k) => gate.invert || (gate.clocked && k === 1);

function boxHeight(gate) {
  return Math.max(gate.inputs, gate.outputs, 1) * PIN_STEP + 12;
}

export function pinPosition(comp, kind, k) {
  if (comp.geo) return geoPin(comp, kind, k); // элемент на месте со скрина
  const gate = GATES[comp.type];
  const h = boxHeight(gate);
  const n = kind === 'in' ? gate.inputs : gate.outputs;
  // Порядок входов на корпусе может отличаться от порядка в описании элемента
  // (у JK-триггера сверху вниз J, C, K). Эталон может задать свой порядок: comp.pinOrder.
  const order = kind === 'in' ? (comp.pinOrder || gate.pinOrder) : null;
  const slot = order ? order.indexOf(k) : k;
  const y = comp.y + (h / (n + 1)) * (slot + 1);
  if (kind === 'in') return { x: comp.x, y };
  return { x: comp.x + BOX_W + (hasInv(gate, k) ? 10 : 0), y };
}

// Прямой провод: ломаная линия «вправо — вверх/вниз — вправо».
// Небольшой сдвиг, чтобы вертикальные участки разных проводов не сливались.
function forwardPath(a, b, i) {
  const mid = Math.round((a.x + b.x) / 2 / GRID) * GRID + ((i % 3) - 1) * 6;
  return `M${a.x},${a.y} H${mid} V${b.y} H${b.x}`;
}

// Обратная связь (провод идёт с выхода назад, на вход левее) — рисуем как на слайдах:
// - между соседними элементами одного столбца — накрест, буквой X (RS-триггер);
// - на элемент дальнего столбца — в обход сверху или снизу (JK-триггер);
// - на свой же вход — петлёй под элементом (T-триггер из D).
function feedbackPath(a, b, src, dst) {
  const hs = boxHeight(GATES[src.type]), hd = boxHeight(GATES[dst.type]);
  const ox = a.x + 12, ix = b.x - 14;
  if (src === dst) {
    const y = src.y + hs + 14;
    return `M${a.x},${a.y} H${ox} V${y} H${ix} V${b.y} H${b.x}`;
  }
  const down = b.y > a.y;
  if (dst.x < src.x - BOX_W - 20) {
    const y = down ? Math.max(src.y + hs, dst.y + hd) + 14 : Math.min(src.y, dst.y) - 14;
    return `M${a.x},${a.y} H${ox} V${y} H${ix} V${b.y} H${b.x}`;
  }
  const y1 = down ? src.y + hs + 12 : src.y - 12;
  const y2 = down ? dst.y - 12 : dst.y + hd + 12;
  return `M${a.x},${a.y} H${ox} V${y1} L${ix},${y2} V${b.y} H${b.x}`;
}

function el(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

// Пины вида «id.out0» / «id.in2»: id элемента может содержать точку, поэтому делим по последней
const isOut = (pin) => pin.slice(pin.lastIndexOf('.') + 1).startsWith('out');
const compOf = (pin) => pin.slice(0, pin.lastIndexOf('.'));
// Провод всегда идёт с выхода на вход — неважно, с какого конца игрок начал
function pairPins(a, b) {
  if (a === b) return null;
  if (isOut(a) && !isOut(b)) return { from: a, to: b };
  if (!isOut(a) && isOut(b)) return { from: b, to: a };
  return null;
}

// circuit — объект { components, wires }, редактор меняет его напрямую.
// onChange() вызывается после каждого изменения схемы или переключателя,
// onState() — после каждой перерисовки (чтобы обновить кнопки «Отменить», «Удалить» и счётчики).
// layout — разметка «как на скрине» (slots, routes, decor): элементы встают на места со скрина,
// а провода идут по тем же линиям. Без layout — обычное поле.
//
// Управление:
// - провод: потяни от вывода к выводу ИЛИ нажми на один вывод, потом на другой (в любом порядке);
// - пустое место (пунктир) со скрина: нажми — туда встанет нужный элемент;
// - нажатие на элемент или провод выделяет его, рядом появляется корзина;
// - Delete / Backspace / правая кнопка мыши — удалить, Ctrl+Z / Ctrl+Y — отменить / вернуть, Esc — сбросить.
export function createEditor(svg, circuit, { onChange = () => {}, onState = () => {}, readOnly = false, layout = null, pinOrders = {} } = {}) {
  const gost = !!layout;
  let hint = null;
  let pendingFrom = null;   // вывод, от которого игрок начал провод нажатием
  let selected = null;      // id выбранного элемента
  let selectedWire = null;  // номер выбранного провода
  let wireSpot = null;      // где нажали на провод — там рисуем корзину
  let gesture = null;       // текущее нажатие: что под пальцем и куда его тянут
  let hover = null;         // мышь без нажатия: { at, target } — «резинка» от выбранного вывода
  let live = null;          // верхний слой: резинка провода, подсветка выводов, корзина
  let pins = {};            // значения сигналов для подсветки
  const sources = {};       // значения переключателей { A: 0, B: 1 }
  const undoStack = [], redoStack = [];

  const toSvg = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  const scale = () => svg.getScreenCTM()?.a || 1; // сколько экранных пикселей в одной единице поля
  const snap = (v) => Math.round(v / GRID) * GRID;
  const byId = (id) => circuit.components.find(c => c.id === id);

  // ---------- История: отменить / вернуть ----------
  const snapshot = () => JSON.stringify({ c: circuit.components, w: circuit.wires });
  function remember() {
    undoStack.push(snapshot());
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
  }
  function restore(s) {
    const o = JSON.parse(s);
    circuit.components = o.c; circuit.wires = o.w;
    selected = selectedWire = pendingFrom = null;
    onChange(); render();
  }
  function undo() { if (!undoStack.length) return false; redoStack.push(snapshot()); restore(undoStack.pop()); return true; }
  function redo() { if (!redoStack.length) return false; undoStack.push(snapshot()); restore(redoStack.pop()); return true; }

  // ---------- Отрисовка ----------
  function renderPlain() {
    svg.replaceChildren();
    const map = Object.fromEntries(circuit.components.map(c => [c.id, c]));

    // Провода: ломаная линия от выхода ко входу
    circuit.wires.forEach((w, i) => {
      const fromId = compOf(w.from), toId = compOf(w.to);
      if (!map[fromId] || !map[toId]) return;
      const a = pinPosition(map[fromId], 'out', Number(w.from.slice(w.from.lastIndexOf('.') + 4)));
      const b = pinPosition(map[toId], 'in', Number(w.to.slice(w.to.lastIndexOf('.') + 3)));
      const on = pins[w.from] === 1;
      const d = b.x > a.x + 20
        ? forwardPath(a, b, i)
        : feedbackPath(a, b, map[fromId], map[toId]);
      if (!readOnly) el('path', { d, class: 'wire-hit', 'data-wire': i }, svg);
      el('path', { d, class: 'wire' + (on ? ' on' : '') + (selectedWire === i ? ' sel' : '') }, svg);
    });

    for (const comp of circuit.components) {
      const gate = GATES[comp.type];
      const h = boxHeight(gate);
      const g = el('g', { 'data-comp': comp.id,
        class: `comp comp-${comp.type.toLowerCase()}` + (selected === comp.id ? ' selected' : '') + (comp.locked ? ' locked' : '') }, svg);

      el('rect', { x: comp.x, y: comp.y, width: BOX_W, height: h, rx: 4 }, g);

      // Подпись: для входов/выходов — имя и значение, для элементов — символ по ГОСТ
      let label = gate.label;
      if (comp.type === 'SWITCH' || comp.type === 'CLOCK') label = `${comp.id}=${sources[comp.id] ?? 0}`;
      if (comp.type === 'LED') {
        const w = circuit.wires.find(w => w.to === `${comp.id}.in0`);
        label = `${comp.id}=${w ? (pins[w.from] ?? '?') : '?'}`;
      }
      if (gate.pins) {
        // Триггер по ГОСТ: слева буквы входов, справа знак «T», между ними черта
        el('line', { x1: comp.x + 26, y1: comp.y, x2: comp.x + 26, y2: comp.y + h, class: 'sep' }, g);
        const t = el('text', { x: comp.x + 43, y: comp.y + 18, 'text-anchor': 'middle' }, g);
        t.textContent = gate.title;
        gate.pins.forEach((name, k) => {
          const p = pinPosition(comp, 'in', k);
          const isClock = gate.clocked && k === gate.inputs - 1;
          if (isClock) el('path', { d: `M${p.x + 6},${p.y - 5} L${p.x + 12},${p.y} L${p.x + 6},${p.y + 5}`, class: 'dyn' }, g);
          const pl = el('text', { x: comp.x + (isClock ? 19 : 15), y: p.y + 5, 'text-anchor': 'middle', class: 'pin-name' }, g);
          pl.textContent = name;
        });
      } else {
        const t = el('text', { x: comp.x + BOX_W / 2, y: comp.y + h / 2 + 5, 'text-anchor': 'middle' }, g);
        t.textContent = label;
      }

      for (let k = 0; k < gate.inputs; k++) {
        const p = pinPosition(comp, 'in', k);
        const id = `${comp.id}.in${k}`;
        el('circle', { cx: p.x, cy: p.y, r: 6, class: 'pin pin-in' + (pendingFrom === id ? ' pending' : '') }, g);
        // невидимый круг побольше — по выводу легко попасть пальцем на телефоне
        if (!readOnly) el('circle', { cx: p.x, cy: p.y, r: 13, class: 'pin-hit', 'data-pin': id }, g);
      }
      for (let k = 0; k < gate.outputs; k++) {
        const p = pinPosition(comp, 'out', k);
        const id = `${comp.id}.out${k}`;
        if (hasInv(gate, k)) {
          el('circle', { cx: comp.x + BOX_W + 4, cy: p.y, r: 4, class: 'inv' }, g); // кружок инверсии
        }
        el('circle', { cx: p.x, cy: p.y, r: 6, class: 'pin pin-out' + (pendingFrom === id ? ' pending' : '') }, g);
        if (!readOnly) el('circle', { cx: p.x, cy: p.y, r: 13, class: 'pin-hit', 'data-pin': id }, g);
        // значение 0/1 подписью, а не только цветом
        if (pins[id] !== undefined) {
          const v = el('text', { x: p.x + 14, y: p.y - 6, class: 'pin-value' }, g);
          v.textContent = pins[id];
        }
      }
    }
  }

  function render() {
    if (gost) renderGost({ svg, circuit, layout, pins, sources, selected, selectedWire, pendingFrom, readOnly, hint, pinPosition });
    else renderPlain();
    if (!readOnly) {
      live = el('g', { class: 'live' }, svg);
      drawLive();
    }
    onState();
  }

  // Точки выводов берём прямо с рисунка — так они совпадают с тем, что видит игрок
  function pinList() {
    return [...svg.querySelectorAll('[data-pin]')].map(c => ({ id: c.dataset.pin, x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }));
  }
  function pinPoint(id) {
    const p = pinList().find(q => q.id === id);
    return p && { x: p.x, y: p.y };
  }
  // Ближайший вывод к точке в пределах радиуса (радиус — в экранных пикселях)
  function nearestPin(p, radiusPx, ok = () => true) {
    const r = radiusPx / scale();
    let best = null, bestD = r;
    for (const q of pinList()) {
      if (!ok(q.id)) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= bestD) { best = q.id; bestD = d; }
    }
    return best;
  }
  // Куда можно довести провод от вывода from: сначала вывод под пальцем, потом ближайший вывод элемента под пальцем
  function dropTarget(from, p, targetEl) {
    const ok = (id) => !!pairPins(from, id);
    const pin = nearestPin(p, 26, ok);
    if (pin) return pin;
    const compEl = targetEl?.closest?.('[data-comp]') || compUnder(p);
    if (!compEl) return null;
    const id = compEl.dataset.comp;
    return nearestPin(p, 1e6, (q) => compOf(q) === id && ok(q));
  }
  function compUnder(p) {
    const s = scale();
    const r = svg.getBoundingClientRect();
    const ctm = svg.getScreenCTM();
    const x = ctm.a * p.x + ctm.e, y = ctm.d * p.y + ctm.f;
    if (x < r.left || x > r.right || y < r.top || y > r.bottom || !s) return null;
    // временно убираем верхний слой, чтобы он не закрывал элементы
    if (live) live.style.display = 'none';
    const hit = document.elementFromPoint(x, y);
    if (live) live.style.display = '';
    return hit?.closest?.('[data-comp]') || null;
  }
  function slotAt(p) {
    if (!gost) return null;
    return layout.slots.find(s => !circuit.components.some(c => c.slot === s.id) &&
      p.x >= s.x && p.x <= s.x + s.geo.w && p.y >= s.y && p.y <= s.y + s.geo.h) || null;
  }

  // Верхний слой: тянущийся провод, подсветка выводов, кнопка-корзина
  function drawLive() {
    if (!live) return;
    live.replaceChildren();
    const s = scale();
    const dragging = gesture?.type === 'pin' && gesture.dragging;
    const from = dragging ? gesture.pin : pendingFrom;
    if (from) {
      const a = pinPoint(from);
      if (a) {
        el('circle', { cx: a.x, cy: a.y, r: 9 / s, class: 'live-ring' }, live);
        const at = dragging ? gesture.cur : hover?.at;
        const target = dragging ? gesture.target : hover?.target;
        const b = target ? pinPoint(target) : at;
        if (b) {
          el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'live-wire' + (target ? ' ok' : ''), style: `stroke-width:${2.5 / s}px;stroke-dasharray:${6 / s} ${4 / s}` }, live);
          if (target) el('circle', { cx: b.x, cy: b.y, r: 9 / s, class: 'live-ring ok' }, live);
        }
      }
    }
    if (gesture?.dragging) return;
    // Корзина рядом с выбранным элементом или проводом
    let at = null;
    if (selected) {
      const comp = byId(selected);
      const g = svg.querySelector(`[data-comp="${CSS.escape(selected)}"]`);
      if (comp && !comp.locked && g) {
        const bb = g.getBBox();
        at = { x: bb.x + bb.width + 4 / s, y: bb.y - 4 / s };
      }
    } else if (selectedWire !== null && wireSpot) {
      at = { x: wireSpot.x + 20 / s, y: wireSpot.y - 20 / s };
    }
    if (at) {
      // не даём корзине уйти за край поля
      const vb = svg.viewBox.baseVal;
      const m = 18 / s;
      at.x = Math.min(Math.max(at.x, vb.x + m), vb.x + vb.width - m);
      at.y = Math.min(Math.max(at.y, vb.y + m), vb.y + vb.height - m);
      const g = el('g', { class: 'trash', 'data-trash': '1', transform: `translate(${at.x},${at.y}) scale(${1 / s})` }, live);
      el('title', {}, g).textContent = 'Delete';
      el('circle', { r: 16 }, g);
      el('path', { d: 'M-6,-4 H6 M-3.5,-4 V-6.5 H3.5 V-4 M-4.8,-4 L-4,7 H4 L4.8,-4 M-1.5,-1 V4.5 M1.5,-1 V4.5' }, g);
    }
  }

  // ---------- Действия ----------
  function connect(a, b) {
    const w = pairPins(a, b);
    if (!w) return false;
    if (circuit.wires.some(x => x.from === w.from && x.to === w.to)) return true;
    remember();
    // ко входу может идти только один провод — старый заменяем
    circuit.wires = circuit.wires.filter(x => x.to !== w.to);
    circuit.wires.push(w);
    onChange();
    return true;
  }

  function tapPin(pin) {
    selected = selectedWire = null;
    if (!pendingFrom || pendingFrom === pin) { pendingFrom = pendingFrom === pin ? null : pin; return; }
    if (connect(pendingFrom, pin)) pendingFrom = null;
    else pendingFrom = pin; // два выхода или два входа подряд — начинаем заново с последнего
  }

  // Ставит элемент на свободное место со скрина: ближайшее к точке, куда его отпустили,
  // или (при добавлении) первое свободное место этого типа
  function placeInSlot(comp, nearest, maxD = 50) {
    const free = layout.slots.filter(s => s.type === comp.type &&
      !circuit.components.some(c => c !== comp && c.slot === s.id));
    let best = null, bestD = Infinity;
    for (const s of free) {
      const d = nearest ? Math.hypot(s.x - comp.x, s.y - comp.y) : 0;
      if (d < bestD) { best = s; bestD = d; }
      if (!nearest) break;
    }
    if (best && (!nearest || bestD < maxD)) {
      comp.slot = best.id; comp.x = best.x; comp.y = best.y; comp.geo = best.geo;
      return true;
    }
    if (nearest) delete comp.slot;
    return false;
  }

  // Новый элемент. slot — конкретное место со скрина, at — точка поля, куда его бросили из палитры.
  function addComponent(type, { slot = null, at = null } = {}) {
    remember();
    let n = 1;
    while (circuit.components.some(c => c.id === `${type.toLowerCase()}${n}`)) n++;
    const comp = { id: `${type.toLowerCase()}${n}`, type, x: 160 + (n % 5) * 20, y: 40 + (n % 5) * 20 };
    if (pinOrders[type]) comp.pinOrder = pinOrders[type]; // выводы как на слайде миссии
    let placed = false;
    if (gost && slot) {
      Object.assign(comp, { slot: slot.id, x: slot.x, y: slot.y, geo: slot.geo });
      placed = true;
    } else if (gost && at) {
      // бросили на поле — ищем ближайшее свободное место этого типа (центр места к точке)
      const free = layout.slots.filter(s => s.type === type && !circuit.components.some(c => c.slot === s.id));
      const best = free.sort((p, q) => Math.hypot(p.x + p.geo.w / 2 - at.x, p.y + p.geo.h / 2 - at.y)
        - Math.hypot(q.x + q.geo.w / 2 - at.x, q.y + q.geo.h / 2 - at.y))[0];
      if (best) { Object.assign(comp, { slot: best.id, x: best.x, y: best.y, geo: best.geo }); placed = true; }
    } else if (gost) placed = placeInSlot(comp, false);
    else if (at) {
      comp.x = snap(at.x - BOX_W / 2); comp.y = snap(at.y - boxHeight(GATES[type]) / 2);
    }
    if (gost && !placed) {
      // Лишний элемент: на скрине для него места нет — ставим в угол поля
      const [vx, vy] = layout.viewBox;
      const gi = GATES[type], h = Math.max(gi.inputs, gi.outputs) * 14 + 10;
      Object.assign(comp, { x: vx + 6 + (n % 4) * 12, y: vy + 6 + (n % 4) * 12,
        geo: { w: 34, h, ins: Array.from({ length: gi.inputs }, (_, k) => h / (gi.inputs + 1) * (k + 1)),
          outs: Array.from({ length: gi.outputs }, (_, k) => h / (gi.outputs + 1) * (k + 1)) } });
    }
    circuit.components.push(comp);
    selected = comp.id; selectedWire = null; pendingFrom = null;
    onChange(); render();
    return comp;
  }

  function deleteComp(id) {
    const comp = byId(id);
    if (!comp || comp.locked) return false; // заранее поставленные входы/выходы миссии не удаляются
    remember();
    circuit.components = circuit.components.filter(c => c.id !== comp.id);
    circuit.wires = circuit.wires.filter(w => compOf(w.from) !== comp.id && compOf(w.to) !== comp.id);
    if (pendingFrom && compOf(pendingFrom) === comp.id) pendingFrom = null;
    selected = null;
    onChange(); render();
    return true;
  }
  function deleteWire(i) {
    if (!circuit.wires[i]) return false;
    remember();
    circuit.wires.splice(i, 1);
    selectedWire = null;
    onChange(); render();
    return true;
  }
  // Удалить то, что выбрано: провод или элемент
  function deleteSelected() {
    if (selectedWire !== null) return deleteWire(selectedWire);
    if (selected) return deleteComp(selected);
    return false;
  }
  function clearAll() {
    if (!circuit.components.some(c => !c.locked) && !circuit.wires.length) return false;
    remember();
    circuit.components = circuit.components.filter(c => c.locked);
    circuit.wires = [];
    selected = selectedWire = pendingFrom = null;
    onChange(); render();
    return true;
  }
  function cancel() {
    if (!pendingFrom && !selected && selectedWire === null) return false;
    selected = selectedWire = pendingFrom = null;
    render();
    return true;
  }

  // ---------- Мышь и пальцы ----------
  if (!readOnly) {
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button > 0) return; // правая кнопка — отдельно (contextmenu)
      if (gesture) return; // второй палец не мешает первому
      const p = toSvg(e.clientX, e.clientY);
      if (e.target.closest('[data-trash]')) { e.preventDefault(); deleteSelected(); return; }
      const touch = e.pointerType !== 'mouse';
      const compEl = e.target.closest('[data-comp]');
      // Вывод: тот, на который нажали, или ближайший рядом (по выводу не надо попадать «в пиксель»)
      let pin = e.target.dataset.pin;
      if (!pin) pin = nearestPin(p, compEl ? 8 : (touch ? 22 : 14));
      const base = { id: e.pointerId, x0: e.clientX, y0: e.clientY, start: p, cur: p, dragging: false, touch };
      if (pin) gesture = { ...base, type: 'pin', pin };
      else if (e.target.dataset.wire !== undefined) gesture = { ...base, type: 'wire', index: Number(e.target.dataset.wire) };
      else if (compEl) {
        const comp = byId(compEl.dataset.comp);
        gesture = { ...base, type: 'comp', comp, dx: p.x - comp.x, dy: p.y - comp.y };
      } else {
        const slot = slotAt(p);
        gesture = { ...base, type: slot ? 'slot' : 'empty', slot };
      }
      hover = null;
      try { svg.setPointerCapture(e.pointerId); } catch { /* не страшно */ }
      e.preventDefault();
    });

    svg.addEventListener('pointermove', (e) => {
      const p = toSvg(e.clientX, e.clientY);
      if (!gesture) {
        // мышь без нажатия: от выбранного вывода к курсору тянется провод
        if (pendingFrom && e.pointerType === 'mouse') {
          hover = { at: p, target: nearestPin(p, 16, (id) => !!pairPins(pendingFrom, id)) };
          drawLive();
        }
        return;
      }
      if (e.pointerId !== gesture.id) return;
      gesture.cur = p;
      if (!gesture.dragging) {
        // дрожание пальца — это ещё нажатие, а не перетаскивание
        const moved = Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0);
        if (moved < (gesture.touch ? 10 : 5)) return;
        gesture.dragging = true;
        if (gesture.type === 'comp') {
          // элементы, стоящие по скрину заранее (входы и выходы), не двигаются
          if (gost && gesture.comp.locked) gesture.type = 'none';
          else remember();
        }
      }
      if (gesture.type === 'comp') {
        const c = gesture.comp;
        const x = gost ? Math.round(p.x - gesture.dx) : snap(p.x - gesture.dx);
        const y = gost ? Math.round(p.y - gesture.dy) : snap(p.y - gesture.dy);
        if (x !== c.x || y !== c.y) { c.x = x; c.y = y; render(); }
      } else if (gesture.type === 'pin') {
        gesture.target = dropTarget(gesture.pin, p, null);
        drawLive();
      }
    });

    const finish = (e, cancelled) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      const g = gesture;
      gesture = null;
      if (cancelled) {
        if (g.type === 'comp' && g.dragging && gost && !g.comp.locked) placeInSlot(g.comp, true);
        render(); return;
      }
      if (g.type === 'pin') {
        if (g.dragging) {
          const target = dropTarget(g.pin, g.cur, null);
          if (target) connect(g.pin, target);
          pendingFrom = null; selected = selectedWire = null;
        } else tapPin(g.pin);
      } else if (g.type === 'wire') {
        if (!g.dragging) {
          selectedWire = selectedWire === g.index ? null : g.index;
          wireSpot = g.start; selected = null; pendingFrom = null;
        }
      } else if (g.type === 'comp') {
        const comp = g.comp;
        if (g.dragging) {
          if (gost && !comp.locked) placeInSlot(comp, true);
          onChange();
        } else if (pendingFrom) {
          // начат провод, а нажали на элемент — подключаем к его ближайшему подходящему выводу
          const target = dropTarget(pendingFrom, g.start, svg.querySelector(`[data-comp="${CSS.escape(comp.id)}"]`));
          if (target && connect(pendingFrom, target)) pendingFrom = null;
          else { pendingFrom = null; selected = comp.id; }
        } else {
          selected = comp.id; selectedWire = null;
          if (comp.type === 'SWITCH' || comp.type === 'CLOCK') {
            sources[comp.id] = sources[comp.id] ? 0 : 1;
            onChange();
          }
        }
      } else if (g.type === 'slot') {
        if (!g.dragging) { addComponent(g.slot.type, { slot: g.slot }); return; }
      } else if (g.type === 'empty' && !g.dragging) {
        selected = selectedWire = pendingFrom = null;
      }
      render();
    };
    svg.addEventListener('pointerup', (e) => finish(e, false));
    svg.addEventListener('pointercancel', (e) => finish(e, true));
    svg.addEventListener('pointerleave', (e) => {
      if (hover && e.pointerType === 'mouse') { hover = null; drawLive(); }
    });

    // Правая кнопка мыши (или долгое нажатие в браузерах, где оно открывает меню) — удалить
    svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (gesture?.dragging) return;
      gesture = null;
      const wire = e.target.dataset?.wire;
      if (wire !== undefined) { deleteWire(Number(wire)); return; }
      const g = e.target.closest?.('[data-comp]');
      if (g) deleteComp(g.dataset.comp);
    });

    // Клавиатура — пока поле на странице
    const onKey = (e) => {
      if (!svg.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const mod = e.ctrlKey || e.metaKey;
      let done = false;
      if (e.key === 'Delete' || e.key === 'Backspace') done = deleteSelected();
      else if (e.key === 'Escape') done = cancel();
      else if (mod && (e.code === 'KeyZ' || e.key.toLowerCase() === 'z')) done = e.shiftKey ? redo() : undo();
      else if (mod && (e.code === 'KeyY' || e.key.toLowerCase() === 'y')) done = redo();
      if (done) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
  }

  render();
  return {
    render,
    addComponent,
    // бросили элемент из палитры: x, y — экранные координаты; false — если мимо поля
    dropComponent(type, x, y) {
      const r = svg.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
      return addComponent(type, { at: toSvg(x, y) });
    },
    deleteSelected,
    clearAll,
    undo, redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    hasSelection: () => selectedWire !== null || (!!selected && !byId(selected)?.locked),
    canClear: () => circuit.components.some(c => !c.locked) || circuit.wires.length > 0,
    resetHistory() { undoStack.length = 0; redoStack.length = 0; selected = selectedWire = pendingFrom = null; render(); },
    sources,
    setPins(newPins) { pins = newPins; render(); },
    setHint(route) { hint = route; render(); },
    placeInSlot: (comp) => gost && placeInSlot(comp, false),
  };
}
