import { loadData, esc } from '../util.js';
import { loadProgress, exportProgress, importProgress } from '../storage.js';
import { t, lang } from '../i18n.js';
import { mmss } from '../exam.js';

export async function showProgress(app) {
  const [questions, progress] = await Promise.all([loadData('data/questions.json'), loadProgress()]);
  const weak = questions.filter(q => {
    const p = progress.questions[q.id];
    return p && p.lastScore < p.max;
  });

  const exams = progress.exams || [];
  const dateLocale = lang === 'kk' ? 'kk-KZ' : 'ru-RU';

  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('progressTitle')}</h1></header>
    <div class="stats">
      <div class="stat"><b>${progress.xp}</b><span>XP</span></div>
      <div class="stat"><b>${Object.keys(progress.missions).length}</b><span>${t('statMissions')}</span></div>
      <div class="stat"><b>${Object.keys(progress.questions).length}</b><span>${t('statQuestions')} ${t('ofN', { n: questions.length })}</span></div>
    </div>
    <section class="card">
      <h2>${t('examHistory')}</h2>
      ${exams.length ? `<ul class="exam-history">${exams.slice().reverse().map(e => `<li><b>${e.score}/${e.total}</b>
        <span class="muted">${new Date(e.date).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' })} · ${mmss(e.seconds)}</span></li>`).join('')}</ul>`
        : `<p class="muted">${t('examNone')} <a href="#/exam">${t('examStart')}</a></p>`}
    </section>
    <section class="card">
      <h2>${t('weakTopics')}</h2>
      ${weak.length ? `<ul>${weak.map(q => `<li>${q.number}. ${esc(q.question)}</li>`).join('')}</ul>` : `<p class="muted">${t('none')}</p>`}
    </section>
    <section class="card">
      <h2>${t('backup')}</h2>
      <p class="muted">${t('backupText')}</p>
      <div class="actions">
        <button type="button" data-act="export">${t('downloadProgress')}</button>
        <label class="file">${t('uploadProgress')} <input type="file" accept=".json" hidden></label>
      </div>
      <p class="msg" role="status"></p>
    </section>`;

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
