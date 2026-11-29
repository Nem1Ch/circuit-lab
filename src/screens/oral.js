import { loadData, esc } from '../util.js';
import { loadProgress, markQuestion } from '../storage.js';
import { t } from '../i18n.js';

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

// #/oral — случайный вопрос, #/oral/q13 — конкретный (ссылки из теории и экзамена)
export async function showOral(app, id) {
  const [questions, progress] = await Promise.all([loadData('data/questions.json'), loadProgress()]);
  const q = questions.find(x => x.id === id) || pickQuestion(questions, progress);

  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('oralTitle')}</h1></header>
    <article class="card">
      <p class="q-meta"><span class="pill">${t('questionN', { n: q.number })}</span> <span class="muted">${esc(q.topic)}</span>
        ${q.sourceCoverage !== 'полностью' ? `<span class="badge">${t('supplementBadge')}</span>` : ''}</p>
      <h2>${esc(q.question)}</h2>
      <textarea rows="6" placeholder="${t('answerPlaceholder')}"></textarea>
      <button type="button" class="primary" data-act="reveal">${t('reveal')}</button>
      <div class="answer" hidden>
        <div class="soft-panel"><h3>${t('short')}</h3><p>${esc(q.shortAnswer)}</p></div>
        <details><summary>${t('full')}</summary><p>${esc(q.fullAnswer)}</p></details>
        <h3>${t('whatExplained')}</h3>
        ${q.requiredPoints.map((p, i) => `<label class="point"><input type="checkbox" data-i="${i}"> ${esc(p)}</label>`).join('')}
        ${q.supplement ? `<p class="supplement"><strong>${t('notInLectures')}</strong> ${esc(q.supplement)}</p>` : ''}
        <p class="muted small">${esc(t('sourceLabel', { src: q.source }))}</p>
        <button type="button" class="primary" data-act="save">${t('saveNext')}</button>
      </div>
    </article>`;

  app.querySelector('[data-act="reveal"]').addEventListener('click', () => {
    app.querySelector('.answer').hidden = false;
  });
  app.querySelector('[data-act="save"]').addEventListener('click', async () => {
    const score = app.querySelectorAll('.point input:checked').length;
    await markQuestion(q.id, score, q.requiredPoints.length);
    if (id) location.hash = '#/oral';
    else { showOral(app); window.scrollTo(0, 0); }
  });
}
