window.BulbarriesMuseum = (exhibits, escape) => {
  const poster = './Изображение ChatGPT 4 дек. 2026 г., 18_59_47.png';
  const film = './kling_20261204_VIDEO_Create_a_1_5987_0.mp4';

  function render() {
    return `<div class="container museum">
      <header class="museum-header">
        <h1 class="h1" id="page-title" tabindex="-1">Галерея Bulbarries</h1>
        <a class="text-link" href="#/catalog">Весь каталог <span aria-hidden="true">↗</span></a>
      </header>
      <div class="museum-layout">
        <div class="museum-stage" aria-hidden="true">
          <div class="museum-room">
            <div class="museum-floor"></div>
            <div class="museum-wall museum-wall-left"></div>
            <div class="museum-wall museum-wall-right"></div>
            ${exhibits.map((exhibit, index) => `<figure class="museum-frame" style="--offset:${index}">
              <img src="${escape(exhibit.image)}" alt="" style="object-position:${escape(exhibit.pos)}" decoding="async">
            </figure>`).join('')}
          </div>
        </div>
        <div class="museum-details">
          <div class="museum-categories" role="group" aria-label="Категории галереи">
            ${exhibits.map((exhibit, index) => `<button type="button" data-exhibit="${index}" aria-pressed="${index === 0}">${escape(exhibit.category)}</button>`).join('')}
          </div>
          <div class="museum-caption" aria-live="polite" aria-atomic="true">
            <h2 class="h2" data-exhibit-name></h2>
            <p data-exhibit-material></p>
          </div>
          <a class="text-link" data-exhibit-link href="#/catalog">О предмете <span aria-hidden="true">↗</span></a>
          <div class="museum-arrows" role="group" aria-label="Переключение экспонатов">
            <button type="button" data-step="-1" aria-label="Предыдущий экспонат">←</button>
            <button type="button" data-step="1" aria-label="Следующий экспонат">→</button>
          </div>
        </div>
      </div>
      <section class="museum-film" aria-labelledby="museum-film-title">
        <h2 class="h2" id="museum-film-title">Фильм Bulbarries</h2>
        <button class="museum-play" type="button" data-film>
          <img src="${poster}" alt="" loading="lazy">
          <span>Смотреть фильм <span aria-hidden="true">▶</span></span>
        </button>
        <p data-film-error role="status" hidden></p>
      </section>
    </div>`;
  }

  function mount(page) {
    const buttons = [...page.querySelectorAll('[data-exhibit]')];
    const frames = [...page.querySelectorAll('.museum-frame')];
    const caption = page.querySelector('[data-exhibit-name]');
    const material = page.querySelector('[data-exhibit-material]');
    const link = page.querySelector('[data-exhibit-link]');
    let active = 0;

    function select(index) {
      active = (index + exhibits.length) % exhibits.length;
      const exhibit = exhibits[active];
      frames.forEach((frame, position) => {
        frame.style.setProperty('--offset', position - active);
        frame.classList.toggle('is-current', position === active);
      });
      buttons.forEach((button, position) => button.setAttribute('aria-pressed', position === active));
      caption.textContent = exhibit.name;
      material.textContent = exhibit.material;
      link.href = `#/catalog/${exhibit.id}`;
    }

    buttons.forEach((button, index) => button.addEventListener('click', () => select(index)));
    page.querySelectorAll('[data-step]').forEach((button) => {
      button.addEventListener('click', () => select(active + Number(button.dataset.step)));
    });
    select(0);

    const play = page.querySelector('[data-film]');
    const error = page.querySelector('[data-film-error]');
    play.addEventListener('click', () => {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.poster = poster;
      video.src = film;
      video.setAttribute('aria-label', 'Фильм Bulbarries');
      error.hidden = true;
      video.addEventListener('error', () => {
        video.replaceWith(play);
        error.textContent = 'Не удалось загрузить фильм. Попробуйте ещё раз.';
        error.hidden = false;
        play.focus();
      }, { once:true });
      play.replaceWith(video);
      video.focus();
      video.play().catch(() => {
        // Если браузер остановил запуск, фильм можно запустить кнопкой плеера.
      });
    });
  }

  return { render, mount };
};
