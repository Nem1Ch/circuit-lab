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

// circuit — объект { components, wires }, редактор меняет его напрямую.
// onChange() вызывается после каждого изменения схемы или переключателя.
// layout — разметка «как на скрине» (slots, routes, decor): элементы встают на места со скрина,
// а провода идут по тем же линиям. Без layout — обычное поле.
export function createEditor(svg, circuit, { onChange = () => {}, readOnly = false, layout = null } = {}) {
  const gost = !!layout;
  let hint = null;
  let pendingFrom = null; // выход, от которого игрок начал тянуть провод
  let selected = null;    // id выбранного элемента
  let drag = null;        // данные перетаскивания
  let pins = {};          // значения сигналов для подсветки
  const sources = {};     // значения переключателей { A: 0, B: 1 }

  const toSvg = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const snap = (v) => Math.round(v / GRID) * GRID;

  function render() {
    if (gost) {
      return renderGost({ svg, circuit, layout, pins, sources, selected, pendingFrom, readOnly, hint, pinPosition });
    }
    svg.replaceChildren();
    const byId = Object.fromEntries(circuit.components.map(c => [c.id, c]));

    // Провода: ломаная линия от выхода ко входу
    circuit.wires.forEach((w, i) => {
      const [fromId, fromPin] = w.from.split('.');
      const [toId, toPin] = w.to.split('.');
      if (!byId[fromId] || !byId[toId]) return;
      const a = pinPosition(byId[fromId], 'out', Number(fromPin.slice(3)));
      const b = pinPosition(byId[toId], 'in', Number(toPin.slice(2)));
      const on = pins[w.from] === 1;
      const d = b.x > a.x + 20
        ? forwardPath(a, b, i)
        : feedbackPath(a, b, byId[fromId], byId[toId]);
      el('path', { d,
        class: 'wire' + (on ? ' on' : ''), 'data-wire': i }, svg);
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
        el('circle', { cx: p.x, cy: p.y, r: 6, class: 'pin pin-in' }, g);
        // невидимый круг побольше — по выводу легко попасть пальцем на телефоне
        el('circle', { cx: p.x, cy: p.y, r: 13, class: 'pin-hit', 'data-pin': `${comp.id}.in${k}` }, g);
      }
      for (let k = 0; k < gate.outputs; k++) {
        const p = pinPosition(comp, 'out', k);
        const id = `${comp.id}.out${k}`;
        if (hasInv(gate, k)) {
          el('circle', { cx: comp.x + BOX_W + 4, cy: p.y, r: 4, class: 'inv' }, g); // кружок инверсии
        }
        el('circle', { cx: p.x, cy: p.y, r: 6, class: 'pin pin-out' + (pendingFrom === id ? ' pending' : '') }, g);
        el('circle', { cx: p.x, cy: p.y, r: 13, class: 'pin-hit', 'data-pin': id }, g);
        // значение 0/1 подписью, а не только цветом
        if (pins[id] !== undefined) {
          const v = el('text', { x: p.x + 14, y: p.y - 6, class: 'pin-value' }, g);
          v.textContent = pins[id];
        }
      }
    }
  }

  // Ставит элемент на свободное место со скрина: ближайшее к точке, куда его отпустили,
  // или (при добавлении) первое свободное место этого типа
  function placeInSlot(comp, nearest) {
    const free = layout.slots.filter(s => s.type === comp.type &&
      !circuit.components.some(c => c !== comp && c.slot === s.id));
    let best = null, bestD = Infinity;
    for (const s of free) {
      const d = nearest ? Math.hypot(s.x - comp.x, s.y - comp.y) : 0;
      if (d < bestD) { best = s; bestD = d; }
      if (!nearest) break;
    }
    if (best && (!nearest || bestD < 50)) {
      comp.slot = best.id; comp.x = best.x; comp.y = best.y; comp.geo = best.geo;
      return true;
    }
    if (nearest) delete comp.slot;
    return false;
  }

  function onPinClick(pin) {
    if (pin.includes('.out')) {
      pendingFrom = pendingFrom === pin ? null : pin;
    } else if (pendingFrom) {
      // ко входу может идти только один провод — старый заменяем
      circuit.wires = circuit.wires.filter(w => w.to !== pin);
      circuit.wires.push({ from: pendingFrom, to: pin });
      pendingFrom = null;
      onChange();
    }
    render();
  }

  if (!readOnly) {
    svg.addEventListener('pointerdown', (e) => {
      const pin = e.target.dataset.pin;
      if (pin) return onPinClick(pin);

      const wire = e.target.dataset.wire;
      if (wire !== undefined) { // нажатие на провод удаляет его
        circuit.wires.splice(Number(wire), 1);
        onChange(); render();
        return;
      }

      const g = e.target.closest('[data-comp]');
      if (!g) { pendingFrom = null; selected = null; render(); return; }
      const comp = circuit.components.find(c => c.id === g.dataset.comp);
      const p = toSvg(e);
      drag = { comp, dx: p.x - comp.x, dy: p.y - comp.y, moved: false };
      svg.setPointerCapture(e.pointerId);
    });

    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = toSvg(e);
      const x = gost ? Math.round(p.x - drag.dx) : snap(p.x - drag.dx);
      const y = gost ? Math.round(p.y - drag.dy) : snap(p.y - drag.dy);
      if (x !== drag.comp.x || y !== drag.comp.y) {
        drag.comp.x = x; drag.comp.y = y; drag.moved = true;
        render();
      }
    });

    svg.addEventListener('pointerup', () => {
      if (!drag) return;
      const { comp, moved } = drag;
      drag = null;
      if (moved && gost && !comp.locked) placeInSlot(comp, true);
      if (!moved) { // это был клик, а не перетаскивание
        selected = comp.id;
        if (comp.type === 'SWITCH' || comp.type === 'CLOCK') {
          sources[comp.id] = sources[comp.id] ? 0 : 1;
        }
      }
      onChange(); render();
    });
  }

  function addComponent(type) {
    let n = 1;
    while (circuit.components.some(c => c.id === `${type.toLowerCase()}${n}`)) n++;
    const comp = { id: `${type.toLowerCase()}${n}`, type, x: 160 + (n % 5) * 20, y: 40 + (n % 5) * 20 };
    if (gost && !placeInSlot(comp, false)) {
      // Лишний элемент: на скрине для него места нет — ставим в угол поля
      const [vx, vy] = layout.viewBox;
      const gi = GATES[type], h = Math.max(gi.inputs, gi.outputs) * 14 + 10;
      Object.assign(comp, { x: vx + 6 + (n % 4) * 12, y: vy + 6 + (n % 4) * 12,
        geo: { w: 34, h, ins: Array.from({ length: gi.inputs }, (_, k) => h / (gi.inputs + 1) * (k + 1)),
          outs: Array.from({ length: gi.outputs }, (_, k) => h / (gi.outputs + 1) * (k + 1)) } });
    }
    circuit.components.push(comp);
    selected = comp.id;
    onChange(); render();
    return comp;
  }

  function deleteSelected() {
    const comp = circuit.components.find(c => c.id === selected);
    if (!comp || comp.locked) return; // заранее поставленные входы/выходы миссии не удаляются
    circuit.components = circuit.components.filter(c => c.id !== comp.id);
    circuit.wires = circuit.wires.filter(w => !w.from.startsWith(comp.id + '.') && !w.to.startsWith(comp.id + '.'));
    selected = null;
    onChange(); render();
  }

  render();
  return {
    render,
    addComponent,
    deleteSelected,
    sources,
    setPins(newPins) { pins = newPins; render(); },
    setHint(route) { hint = route; render(); },
    placeInSlot: (comp) => gost && placeInSlot(comp, false),
  };
}
