import { GATES } from './gates.js';

// Для каждого входа запоминаем, какой выход к нему подключён:
// { "g1.in0": "A.out0", ... }
export function buildInputMap(circuit) {
  const map = {};
  for (const w of circuit.wires) map[w.to] = w.from;
  return map;
}

function readInputs(comp, gate, pins, inputMap) {
  const values = [];
  for (let k = 0; k < gate.inputs; k++) {
    const src = inputMap[`${comp.id}.in${k}`];
    values.push(src ? (pins[src] ?? 0) : 0); // неподключённый вход читается как 0
  }
  return values;
}

// Пересчитываем все элементы, пока значения не перестанут меняться.
// withDelay = false — «включение питания»: элементы считаются по очереди, схема с памятью
//   сразу встаёт в какое-то устойчивое состояние (как реальный триггер при включении).
// withDelay = true — все элементы переключаются одновременно, с одинаковой задержкой.
//   Так видны гонки: например, JK-триггер на И-НЕ при J=K=C=1 или RS-триггер
//   после одновременного снятия R=S=1 переключаются без конца.
function propagate(circuit, inputMap, sources, ff, pins, withDelay) {
  for (let round = 0; round < 100; round++) {
    let changed = false;
    const before = withDelay ? { ...pins } : pins;
    for (const comp of circuit.components) {
      const gate = GATES[comp.type];
      const ins = readInputs(comp, gate, before, inputMap);
      if (gate.latch) {
        // защёлка: состояние меняется сразу, пока активен уровень управления
        const q = ff[comp.id] ? ff[comp.id].q : 0;
        const nq = gate.latch(ins, q);
        if (!ff[comp.id]) ff[comp.id] = { q: nq, clk: gate.clocked ? ins[gate.clk] : 0 };
        else if (nq !== q) { ff[comp.id].q = nq; changed = true; }
      }
      const ctx = { value: sources[comp.src ?? comp.id], q: ff[comp.id] ? ff[comp.id].q : 0 };
      gate.calc(ins, ctx).forEach((v, k) => {
        const key = `${comp.id}.out${k}`;
        if (pins[key] !== v) { pins[key] = v; changed = true; }
      });
    }
    if (!changed) return true;
  }
  return false; // схема не успокоилась — например, генерация в кольце из NOT
}

// sources — значения переключателей и такта: { A: 1, B: 0, CLK: 1 }
// state — память схемы между вызовами:
//   state.pins — значения на всех выходах (нужно для защёлок на NOR/NAND),
//   state.ff   — состояния триггеров { id: { q, clk } }.
// Для таблицы истинности передаём пустое состояние, для живой схемы — одно и то же.
export function newState() {
  return { pins: {}, ff: {}, powered: false };
}

export function simulate(circuit, sources, state = newState()) {
  const inputMap = buildInputMap(circuit);
  const { pins, ff } = state;
  for (let round = 0; round < 50; round++) {
    if (!propagate(circuit, inputMap, sources, ff, pins, state.powered)) return { pins, stable: false };
    state.powered = true;

    // Ищем триггеры, у которых такт перешёл из 0 в 1 (у двухступенчатых «TT» — из 1 в 0)
    const edged = [];
    for (const comp of circuit.components) {
      const gate = GATES[comp.type];
      if (!gate.clocked) continue;
      const ins = readInputs(comp, gate, pins, inputMap);
      const clk = ins[gate.clk ?? ins.length - 1];
      if (!ff[comp.id]) ff[comp.id] = { q: 0, clk };
      const prev = ff[comp.id].clk;
      const edge = gate.edge === 'fall' ? (prev === 1 && clk === 0) : (prev === 0 && clk === 1);
      if (edge) edged.push({ comp, gate, ins });
      ff[comp.id].clk = clk;
    }
    if (edged.length === 0) return { pins, stable: true };

    // Сначала считаем все новые состояния, потом записываем —
    // так все триггеры срабатывают «одновременно», как в синхронной схеме.
    const nextQ = edged.map(e => e.gate.next(e.ins, ff[e.comp.id].q));
    edged.forEach((e, i) => { ff[e.comp.id].q = nextQ[i]; });
  }
  return { pins, stable: false };
}

// Значения на индикаторах: { Y: 1, Q0: 0, ... }
export function readLeds(circuit, pins) {
  const inputMap = buildInputMap(circuit);
  const result = {};
  for (const comp of circuit.components) {
    if (comp.type !== 'LED') continue;
    const src = inputMap[`${comp.id}.in0`];
    result[comp.id] = src ? (pins[src] ?? 0) : 0;
  }
  return result;
}
