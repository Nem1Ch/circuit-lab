// Режим автора: #/preview/m_d_trigger — эталон миссии на листе, как на скрине (для сверки)
import { loadJSON, asset } from '../util.js';
import { simulate, newState } from '../sim/simulator.js';
import { createEditor } from '../ui/editor.js';

export async function showPreview(app, id) {
  const mission = await loadJSON(`data/missions/${id}.json`);
  const ref = await loadJSON(mission.reference);
  const L = mission.layout;
  const overlay = new URLSearchParams(location.hash.split('?')[1] || '').has('overlay');
  app.innerHTML = `<div class="sheet preview"><svg class="canvas gost" viewBox="${L.viewBox.join(' ')}"></svg></div>`;
  const layout = { ...L, overlay: { ...L.overlay, src: asset(L.overlay.src) }, showSlots: false, showOverlay: overlay, plain: true };
  const ed = createEditor(app.querySelector('svg'), ref, { readOnly: true, layout });
  ed.setPins(simulate(ref, {}, newState()).pins);
}
