// Проверяет, выполнен ли шаг видео на рабочем поле.
// doneWhen: { components: { not: 2, and: 2 } } | { minWires: 6 } | { outputConnected: "Y" }
export function isStepDone(circuit, doneWhen) {
  if (!doneWhen) return false;

  if (doneWhen.components) {
    for (const [type, need] of Object.entries(doneWhen.components)) {
      const have = circuit.components.filter(c => c.type === type.toUpperCase()).length;
      if (have < need) return false;
    }
  }
  if (doneWhen.minWires && circuit.wires.length < doneWhen.minWires) return false;
  if (doneWhen.outputConnected) {
    const pin = `${doneWhen.outputConnected}.in0`;
    if (!circuit.wires.some(w => w.to === pin)) return false;
  }
  return true;
}

// Первый невыполненный шаг — к нему и перематывает кнопка «Покажи мой шаг»
export function currentStep(circuit, chapters) {
  return chapters.find(ch => ch.doneWhen && !isStepDone(circuit, ch.doneWhen))
    || chapters[chapters.length - 1];
}
