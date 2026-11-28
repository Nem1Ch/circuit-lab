import { loadJSON, esc } from '../util.js';
import { loadProgress, markQuestion } from '../storage.js';

// Чаще показываем вопросы, которые ещё не открывали или на которых были пробелы
function pickQuestion(questions, progress) {
  const weight = (q) => {
    const p = progress.questions[q.id];
    if (!p) return 3;
    return 1 + (p.max - p.lastScore); // чем больше пропущено пунктов, тем чаще
  };
  const total = questions.reduce((sum, q) => sum + weight(q), 0);
  let r = Math.random() * total;
  for (const q of questions) {
    r -= weight(q);
    if (r <= 0) return q;
  }
  return questions[questions.length - 1];
}

export async function showOral(app) {
  const [questions, progress] = await Promise.all([loadJSON('data/questions.json'), loadProgress()]);
  const q = pickQuestion(questions, progress);

  app.innerHTML = `
    <header class="bar"><a href="#/">← Карта</a><h1>Вопросы преподавателя</h1></header>
    <article class="card">
      <p class="muted">Вопрос ${q.number} · ${esc(q.topic)}
        ${q.sourceCoverage !== 'полностью' ? '<span class="badge">Дополнение к лекциям</span>' : ''}</p>
      <h2>${esc(q.question)}</h2>
      <textarea rows="6" placeholder="Ответь своими словами, потом открой эталон"></textarea>
      <button type="button" class="primary" data-act="reveal">Показать эталон</button>
      <div class="answer" hidden>
        <h3>Кратко</h3><p>${esc(q.shortAnswer)}</p>
        <details><summary>Полный ответ</summary><p>${esc(q.fullAnswer)}</p></details>
        <h3>Что ты смог объяснить?</h3>
        ${q.requiredPoints.map((p, i) => `<label class="point"><input type="checkbox" data-i="${i}"> ${esc(p)}</label>`).join('')}
        ${q.supplement ? `<p class="supplement"><strong>Чего нет в лекциях:</strong> ${esc(q.supplement)}</p>` : ''}
        <p class="muted">Источник: ${esc(q.source)}</p>
        <button type="button" class="primary" data-act="save">Сохранить и дальше</button>
      </div>
    </article>`;

  app.querySelector('[data-act="reveal"]').addEventListener('click', () => {
    app.querySelector('.answer').hidden = false;
  });
  app.querySelector('[data-act="save"]').addEventListener('click', async () => {
    const score = app.querySelectorAll('.point input:checked').length;
    await markQuestion(q.id, score, q.requiredPoints.length);
    showOral(app);
  });
}
