import { loadJSON, esc } from '../util.js';
import { loadProgress, exportProgress, importProgress } from '../storage.js';

export async function showProgress(app) {
  const [questions, progress] = await Promise.all([loadJSON('data/questions.json'), loadProgress()]);
  const weak = questions.filter(q => {
    const p = progress.questions[q.id];
    return p && p.lastScore < p.max;
  });

  app.innerHTML = `
    <header class="bar"><a href="#/">← Карта</a><h1>Прогресс</h1></header>
    <p><b>${progress.xp} XP</b> · миссий пройдено: ${Object.keys(progress.missions).length}
       · вопросов отвечено: ${Object.keys(progress.questions).length} из ${questions.length}</p>
    <h2>Слабые темы</h2>
    ${weak.length ? `<ul>${weak.map(q => `<li>${q.number}. ${esc(q.question)}</li>`).join('')}</ul>` : '<p class="muted">Пока нет.</p>'}
    <h2>Резервная копия</h2>
    <p class="muted">Прогресс хранится только в этом браузере. Сохрани файл, чтобы перенести его на другое устройство.</p>
    <button type="button" data-act="export">Скачать прогресс</button>
    <label class="file">Загрузить из файла <input type="file" accept=".json" hidden></label>
    <p class="msg" role="status"></p>`;

  app.querySelector('[data-act="export"]').addEventListener('click', () => exportProgress(progress));
  app.querySelector('input[type="file"]').addEventListener('change', async (e) => {
    try {
      await importProgress(e.target.files[0]);
      showProgress(app);
    } catch (err) {
      app.querySelector('.msg').textContent = err.message;
    }
  });
}
