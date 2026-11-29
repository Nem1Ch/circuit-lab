import { isStepDone, currentStep } from '../sim/steps.js';
import { t } from '../i18n.js';

// root — пустой <div>, video — описание видео из JSON миссии (пути уже с BASE_URL),
// getCircuit — функция, возвращающая текущую схему игрока.
export function createVideoGuide(root, video, getCircuit) {
  root.innerHTML = `
    <video preload="none" controls playsinline></video>
    <div class="vg-tools">
      <button type="button" data-act="mystep">${t('myStep')}</button>
      <button type="button" data-act="pip">${t('pip')}</button>
      <button type="button" data-act="offline">${t('offline')}</button>
      <label><input type="checkbox" data-act="pause"> ${t('pauseSteps')}</label>
      <select data-act="speed" aria-label="${t('speed')}">
        <option value="0.5">0.5×</option><option value="0.75">0.75×</option>
        <option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
      </select>
    </div>
    <ol class="vg-chapters"></ol>`;

  const videoEl = root.querySelector('video');
  const list = root.querySelector('.vg-chapters');
  const pauseBox = root.querySelector('[data-act="pause"]');
  const chapters = video.chapters;
  let waitingFor = null; // индекс шага, на котором видео ждёт игрока

  videoEl.src = video.src;
  if (video.subtitles) {
    const track = document.createElement('track');
    Object.assign(track, { kind: 'subtitles', srclang: 'ru', label: 'Русский', src: video.subtitles, default: video.subtitlesOn !== false });
    // subtitlesOn: false — подписи уже вшиты в ролик, дорожка включается кнопкой CC плеера
    videoEl.appendChild(track);
  }

  function seek(seconds) {
    videoEl.currentTime = seconds;
    videoEl.play().catch(() => {}); // браузер может запретить автозапуск — это не ошибка
  }

  chapters.forEach((ch) => {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button">${ch.title}</button>`;
    li.querySelector('button').addEventListener('click', () => seek(ch.start));
    list.appendChild(li);
  });

  root.querySelector('[data-act="mystep"]').addEventListener('click', () => {
    seek(currentStep(getCircuit(), chapters).start);
  });

  root.querySelector('[data-act="pip"]').addEventListener('click', () => {
    if (document.pictureInPictureEnabled) videoEl.requestPictureInPicture().catch(() => {});
  });
  // Видео кэшируется только по кнопке: целиком, одним запросом.
  // Дальше service worker отдаёт его из кэша (см. vite.config.js, cacheName 'videos').
  root.querySelector('[data-act="offline"]').addEventListener('click', async (e) => {
    if (!('caches' in window)) return;
    e.target.disabled = true;
    try {
      const cache = await caches.open('videos');
      await cache.add(video.src);
      e.target.textContent = t('saved');
    } catch {
      e.target.disabled = false;
      e.target.textContent = t('retry');
    }
  });
  root.querySelector('[data-act="speed"]').addEventListener('change', (e) => {
    videoEl.playbackRate = Number(e.target.value);
  });

  // Номер главы для момента времени
  const chapterAt = (t) => {
    let idx = 0;
    chapters.forEach((ch, i) => { if (t >= ch.start) idx = i; });
    return idx;
  };

  // «Пауза по шагам»: в конце шага видео ждёт, пока игрок повторит его на поле
  videoEl.addEventListener('timeupdate', () => {
    if (!pauseBox.checked || waitingFor !== null) return;
    const i = chapterAt(videoEl.currentTime);
    const ch = chapters[i], next = chapters[i + 1];
    if (next && ch.doneWhen && videoEl.currentTime >= next.start - 0.5 && !isStepDone(getCircuit(), ch.doneWhen)) {
      videoEl.pause();
      waitingFor = i;
    }
  });

  // Вызывать после каждого изменения схемы: отмечает выполненные шаги
  function refresh() {
    const circuit = getCircuit();
    [...list.children].forEach((li, i) => {
      li.classList.toggle('done', isStepDone(circuit, chapters[i].doneWhen));
    });
    if (waitingFor !== null && isStepDone(circuit, chapters[waitingFor].doneWhen)) {
      waitingFor = null;
      videoEl.play().catch(() => {});
    }
  }

  refresh();
  return {
    refresh,
    videoEl,
    showMyStep: () => seek(currentStep(getCircuit(), chapters).start),
  };
}
