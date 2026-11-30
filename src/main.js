import './style.css';
import { showMap } from './screens/map.js';
import { showMission, missionGuestPreview } from './screens/mission.js';
import { showOral } from './screens/oral.js';
import { showProgress } from './screens/progress.js';
import { showPreview } from './screens/preview.js';
import { showTheory } from './screens/theory.js';
import { showExam } from './screens/exam.js';
import { showCards } from './screens/cards.js';
import { showAccount } from './screens/account.js';
import { showLeaders } from './screens/leaders.js';
import { accountsOn, currentUser, getSyncState, syncOnStart } from './account.js';
import { currentTheme, applyTheme, toggleTheme } from './theme.js';
import { esc, asset } from './util.js';
import { t, lang, setLang } from './i18n.js';
import { startUpdates } from './update.js';

const app = document.getElementById('app');
const top = document.getElementById('topbar');
setLang(lang);
applyTheme(currentTheme());
startUpdates();

const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
const USER = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>';

// Верхняя панель: логотип, разделы и переключатель языка RU / KZ
function renderTop() {
  const [, screen] = location.hash.split('/');
  const cur = (s) => (screen || '') === s ? ' class="active" aria-current="page"' : '';
  top.innerHTML = `
    <div class="topbar-in">
      <a class="brand" href="#/"><img src="${asset('icons/logo.svg')}" alt="" width="34" height="34"><span>CIRCUIT <b>LAB</b></span></a>
      <nav class="topnav">
        <a href="#/"${cur('')}>${t('navMap')}</a>
        <a href="#/theory"${cur('theory')}>${t('navTheory')}</a>
        <a href="#/cards"${cur('cards')}>${t('navCards')}</a>
        <a href="#/exam"${cur('exam')}>${t('navExam')}</a>
        <a href="#/oral"${cur('oral')}>${t('navOral')}</a>
        <a href="#/progress"${cur('progress')}>${t('navProgress')}</a>
        ${accountsOn ? `<a href="#/leaders"${cur('leaders')}>${t('navLeaders')}</a>` : ''}
      </nav>
      ${accountsOn ? accountBtn(cur('account')) : ''}
      <button type="button" class="theme-btn" data-act="theme" aria-pressed="${currentTheme() === 'dark'}"
        aria-label="${t('themeToggle')}" title="${t(currentTheme() === 'dark' ? 'themeLight' : 'themeDark')}">${currentTheme() === 'dark' ? SUN : MOON}</button>
      <div class="lang" role="group" aria-label="${t('langLabel')}">
        <button type="button" data-lang="ru" aria-pressed="${lang === 'ru'}">RU</button>
        <button type="button" data-lang="kk" aria-pressed="${lang === 'kk'}">KZ</button>
      </div>
    </div>`;
  top.querySelector('[data-act="theme"]').addEventListener('click', () => { toggleTheme(); renderTop(); });
  top.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.lang === lang) return;
    setLang(b.dataset.lang);
    route();
  }));
}

// Кнопка аккаунта: «Войти» для гостя, ник и точка синхронизации — после входа
function accountBtn(active) {
  const user = currentUser();
  const label = user ? user.nick : t('navLogin');
  return `<a class="acc-btn${user ? ' in' : ''}" href="#/account"${active} title="${esc(user ? `${user.nick} · ${t(`sync.${getSyncState()}`)}` : t('navLogin'))}">
    ${USER}<span class="acc-name">${esc(label)}</span>${user ? `<i class="sync-dot" data-state="${getSyncState()}"></i>` : ''}</a>`;
}
window.addEventListener('account-change', renderTop);

// Хеш-маршруты (#/mission/m_xor_basic) работают на GitHub Pages
// без настройки сервера и не ломаются при обновлении страницы.
let navigation = 0;

async function route() {
  const myNavigation = ++navigation;
  renderTop();
  const [, screen, id] = location.hash.split('/');
  // Экран рисуется в отдельный контейнер и показывается, только если игрок
  // не успел за это время перейти на другой экран (иначе старый экран «перебьёт» новый).
  const view = document.createElement('div');
  // Миссии и экзамен — только после входа (теория, карточки, тренажёр и видео открыты всем).
  // Форма входа встаёт на место закрытого экрана, так что после входа игрок остаётся там же.
  const gated = accountsOn && !currentUser() && (screen === 'mission' || screen === 'exam');
  try {
    if (gated) await showAccount(view, { gate: screen, onDone: route, ...(screen === 'mission' ? await missionGuestPreview(id) : {}) });
    else if (screen === 'mission') await showMission(view, id);
    else if (screen === 'oral') await showOral(view, id);
    else if (screen === 'theory') await showTheory(view, id);
    else if (screen === 'exam') await showExam(view);
    else if (screen === 'cards') await showCards(view);
    else if (screen === 'account') await showAccount(view);
    else if (screen === 'leaders') await showLeaders(view);
    else if (screen === 'progress') await showProgress(view);
    else if (screen === 'preview') await showPreview(view, id.split('?')[0]);
    else await showMap(view);
  } catch (err) {
    view.innerHTML = `<p class="msg error">${esc(t('screenError', { err: err.message }))}</p><a href="#/">${t('toMap')}</a>`;
  }
  if (myNavigation !== navigation) return;
  app.replaceChildren(view);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
// Подтягиваем прогресс с других устройств; если что-то пришло — перерисовываем экран
// Прогресс из облака поменялся (вход, другое устройство, правка в базе) — перерисовываем экран,
// кроме тех, где игрок прямо сейчас что-то делает
const calmRoute = () => { if (!['mission', 'exam', 'account'].includes(location.hash.split('/')[1])) route(); };
window.addEventListener('progress-synced', calmRoute);
syncOnStart();
