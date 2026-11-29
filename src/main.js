import './style.css';
import { showMap } from './screens/map.js';
import { showMission } from './screens/mission.js';
import { showOral } from './screens/oral.js';
import { showProgress } from './screens/progress.js';
import { showPreview } from './screens/preview.js';
import { esc, asset } from './util.js';
import { t, lang, setLang } from './i18n.js';

const app = document.getElementById('app');
const top = document.getElementById('topbar');
setLang(lang);

// Верхняя панель: логотип, разделы и переключатель языка RU / KZ
function renderTop() {
  const [, screen] = location.hash.split('/');
  const cur = (s) => (screen || '') === s ? ' class="active" aria-current="page"' : '';
  top.innerHTML = `
    <div class="topbar-in">
      <a class="brand" href="#/"><img src="${asset('icons/logo.svg')}" alt="" width="34" height="34"><span>CIRCUIT <b>LAB</b></span></a>
      <nav class="topnav">
        <a href="#/"${cur('')}>${t('navMap')}</a>
        <a href="#/oral"${cur('oral')}>${t('navOral')}</a>
        <a href="#/progress"${cur('progress')}>${t('navProgress')}</a>
      </nav>
      <div class="lang" role="group" aria-label="${t('langLabel')}">
        <button type="button" data-lang="ru" aria-pressed="${lang === 'ru'}">RU</button>
        <button type="button" data-lang="kk" aria-pressed="${lang === 'kk'}">KZ</button>
      </div>
    </div>`;
  top.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.lang === lang) return;
    setLang(b.dataset.lang);
    route();
  }));
}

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
  try {
    if (screen === 'mission') await showMission(view, id);
    else if (screen === 'oral') await showOral(view);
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
