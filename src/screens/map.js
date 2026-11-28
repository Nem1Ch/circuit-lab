import { loadJSON, esc, asset } from '../util.js';
import { loadProgress } from '../storage.js';

// Цвет зоны — как у её значка
const TINT = { logic: '#4fa3ff', combo: '#3fd0a4', memory: '#4fa3ff', registers: '#ffb547', counter: '#ffb547' };

export async function showMap(app) {
  const [zones, progress] = await Promise.all([loadJSON('data/zones.json'), loadProgress()]);
  const starsOf = (id) => progress.missions[id]?.stars || 0;
  const all = zones.flatMap(z => z.missions);
  const done = all.filter(m => starsOf(m.id) > 0).length;

  app.innerHTML = `
    <header class="hero">
      <div>
        <div class="logo">CIRCUIT<span>LAB</span></div>
        <p class="muted">Схемы из лекций ОАЗИ — собери их так же, как на слайде, и проверь в работе.</p>
      </div>
      <nav class="hero-nav">
        <a class="chip" href="#/oral">🎓 Вопросы преподавателя</a>
        <a class="chip" href="#/progress">⚡ ${progress.xp} XP</a>
      </nav>
      <div class="total"><div class="total-bar"><i style="width:${Math.round((done / all.length) * 100)}%"></i></div>
        <span class="muted">Собрано ${done} из ${all.length}</span></div>
    </header>
    <div class="notice video-notice">🎬 <b>Обязательно смотрите видео!</b> В каждой миссии есть кнопка «Видео-гид»: там схема разобрана по шагам. Сначала посмотрите ролик, потом собирайте.</div>
    <div class="zones">
      ${zones.map(z => {
        const zd = z.missions.filter(m => starsOf(m.id) > 0).length;
        return `
        <section class="zone" style="--tint:${TINT[z.id] || '#4fa3ff'}">
          <div class="zone-head">
            ${z.icon ? `<img src="${asset(z.icon)}" alt="" width="40" height="40">` : ''}
            <div><h2>${esc(z.title)}</h2><p class="muted">${esc(z.block)}</p></div>
            <span class="zone-count">${zd}/${z.missions.length}</span>
          </div>
          <ol class="missions">
            ${z.missions.map((m, i) => {
              const s = starsOf(m.id);
              return `<li><a class="mission-row${s ? ' done' : ''}" href="#/mission/${m.id}">
                <span class="num">${i + 1}</span><span class="t">${esc(m.title)}</span>
                <span class="stars" aria-label="звёзд: ${s}">${'★'.repeat(s)}<span class="off">${'★'.repeat(3 - s)}</span></span></a></li>`;
            }).join('')}
          </ol>
        </section>`;
      }).join('')}
    </div>
    <footer class="site-footer">
      <p class="author">Автор: <b>Elnur x Claude</b></p>
      <p class="disclaimer"><b>Дисклеймер.</b> Этот сайт на 99% создан с помощью искусственного интеллекта. Он сделан только для того, чтобы хоть чуть-чуть помочь в подготовке к ОАЗИ, и может содержать ошибки. Сверяйтесь с лекциями и преподавателем. Автор не несёт никакой ответственности за результаты использования сайта.</p>
    </footer>`;
}
