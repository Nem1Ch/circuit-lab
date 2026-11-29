// Временная диаграмма: входы и выходы на общей шкале времени.
// Новая точка добавляется при каждом изменении сигналов (переключатель, такт, сборка схемы).
import { t } from '../i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const MAX = 32;      // сколько последних изменений показываем
const ROW = 30;      // высота строки
const LEFT = 64;     // место под имя сигнала
const STEP = 18;     // ширина одного шага

export function createTiming(root, signals) {
  let samples = [];
  root.innerHTML = `
    <div class="timing-head"><b>${t('timingTitle')}</b>
      <button type="button" data-act="timing-clear">${t('clear')}</button></div>
    <svg class="timing" role="img" aria-label="${t('timingTitle')}"></svg>`;
  const svg = root.querySelector('svg');
  root.querySelector('[data-act="timing-clear"]').addEventListener('click', () => {
    samples = samples.slice(-1);
    render();
  });

  function el(tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    svg.appendChild(n);
    return n;
  }

  function render() {
    const w = LEFT + MAX * STEP + 8, h = signals.length * ROW + 6;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', w); // натуральный размер, на узком экране сжимается
    svg.replaceChildren();
    signals.forEach((s, r) => {
      const top = r * ROW + 6, hi = top + 4, lo = top + ROW - 8;
      const t = el('text', { x: 4, y: top + ROW / 2 + 2, class: 'timing-name' });
      t.textContent = s.name || s.id;
      el('line', { x1: LEFT, y1: lo, x2: w - 8, y2: lo, class: 'timing-base' });
      if (!samples.length) return;
      let d = '';
      samples.forEach((smp, i) => {
        const v = smp[s.id] ? hi : lo, x = LEFT + i * STEP;
        d += i === 0 ? `M${x},${v}` : ` V${v}`;
        d += ` H${x + STEP}`;
      });
      el('path', { d, class: 'timing-line' + (s.kind === 'out' ? ' out' : '') });
    });
  }

  render();
  return {
    // values — { C: 1, Q: 0, ... }
    record(values) {
      const last = samples[samples.length - 1];
      if (last && signals.every(s => last[s.id] === values[s.id])) return;
      samples.push({ ...values });
      if (samples.length > MAX) samples = samples.slice(-MAX);
      render();
    },
  };
}
