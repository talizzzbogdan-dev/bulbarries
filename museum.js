window.BulbarriesMuseum = (zones, escape) => {
  const film = './gravity-scroll.mp4';

  function render() {
    return `<div class="exhibition">
      <section class="film-passage" aria-label="Входная сцена Bulbarries">
        <div class="film-view">
          <video class="film-motion" src="${film}" poster="gravity-opening.jpg" muted playsinline preload="metadata" aria-hidden="true"></video>
          <div class="film-wash" aria-hidden="true"></div>
          <h1 class="film-wordmark" id="page-title" tabindex="-1">Bulbarries<span>.by</span></h1>
          <a class="film-store" href="#/catalog">Каталог <span aria-hidden="true">↗</span></a>
          <button class="film-enter" type="button" data-enter>Войти в музей <span aria-hidden="true">↓</span></button>
        </div>
      </section>
      <section class="museum-passage" aria-label="Музей Bulbarries">
        <div class="museum-view">
          <canvas class="museum-canvas" aria-hidden="true"></canvas>
          <div class="museum-shade"></div>
          <a class="museum-store" href="#/catalog">Каталог <span aria-hidden="true">↗</span></a>
          <div class="museum-labels">
            ${zones.map((zone, i) => `<div class="museum-label" data-zone="${i}" ${i ? 'hidden' : ''}>
              <p class="museum-category">${escape(zone.category)}</p>
              <h2>${escape(zone.name)}</h2>
              <a href="#/catalog/${escape(zone.product)}">О предмете <span aria-hidden="true">↗</span></a>
              <a href="#/collections/${escape(zone.group)}">Смотреть раздел <span aria-hidden="true">↗</span></a>
            </div>`).join('')}
          </div>
          <nav class="museum-index" aria-label="Залы музея">
            ${zones.map((zone, i) => `<button type="button" data-stop="${i}" aria-label="${escape(zone.category)}" aria-pressed="${i === 0}">0${i + 1}</button>`).join('')}
          </nav>
          <p class="museum-unavailable" role="status" hidden>Трёхмерная сцена недоступна на этом устройстве.</p>
        </div>
      </section>
    </div>`;
  }

  function mount(page, direct) {
    const controls = new AbortController();
    const options = { signal:controls.signal };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const filmPassage = page.querySelector('.film-passage');
    const filmView = page.querySelector('.film-view');
    const video = page.querySelector('video');
    const museumPassage = page.querySelector('.museum-passage');
    const canvas = page.querySelector('canvas');
    const labels = [...page.querySelectorAll('[data-zone]')];
    const stops = [...page.querySelectorAll('[data-stop]')];
    const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
    let frame = 0;
    let hall;
    let pending = false;
    let active = -1;
    let videoTime = 0;
    let cameraPosition;

    function seek() {
      if (video.readyState >= 1 && !video.seeking && Math.abs(video.currentTime - videoTime) > 0.045) {
        video.currentTime = videoTime;
      }
    }

    function startHall() {
      if (pending) return;
      pending = true;
      import('./museum-world.js').then(({ createMuseum }) => {
        if (controls.signal.aborted) return;
        hall = createMuseum(canvas);
        schedule();
      }).catch(() => {
        if (!controls.signal.aborted) page.querySelector('.museum-unavailable').hidden = false;
      });
    }

    function paint() {
      frame = 0;
      const filmBounds = filmPassage.getBoundingClientRect();
      const p = clamp(-filmBounds.top / Math.max(1, filmBounds.height - filmView.offsetHeight));
      const title = clamp((p - 0.66) / 0.16);
      filmView.style.setProperty('--title', reduced ? 1 : title);
      filmView.style.setProperty('--wash', reduced ? 0.16 : clamp((p - 0.83) / 0.17));
      filmView.style.setProperty('--hint', 1 - clamp(p * 4));
      if (Number.isFinite(video.duration) && !reduced) {
        const duration = Math.max(0, video.duration - 0.125);
        const firstMotion = 0.085 * (1 - Math.exp(-p * 12));
        videoTime = Math.min(duration, duration * (p * .915 + firstMotion));
        seek();
      }

      const bounds = museumPassage.getBoundingClientRect();
      if (bounds.top < innerHeight * 1.65) startHall();
      const progress = clamp(-bounds.top / Math.max(1, bounds.height - canvas.parentElement.offsetHeight));
      const position = progress * (zones.length - 1);
      const next = Math.round(position);
      if (next !== active) {
        active = next;
        labels.forEach((label, i) => { label.hidden = i !== active; });
        stops.forEach((button, i) => button.setAttribute('aria-pressed', i === active));
      }
      if (hall && bounds.top < innerHeight && bounds.bottom > 0) {
        const previous = cameraPosition ?? position;
        cameraPosition = reduced || Math.abs(previous - position) < .003 ? (reduced ? active : position)
          : previous + (position - previous) * .19;
        hall.draw(cameraPosition);
        if (!reduced && cameraPosition !== position) schedule();
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    const enter = page.querySelector('[data-enter]');
    const jump = (index, smooth = true) => {
      const bounds = museumPassage.getBoundingClientRect();
      const distance = bounds.height - canvas.parentElement.offsetHeight;
      window.scrollTo({
        top:window.scrollY + bounds.top + distance * index / (zones.length - 1),
        behavior:!reduced && smooth ? 'smooth' : 'instant'
      });
    };
    enter.addEventListener('click', () => {
      jump(0);
      stops[0].focus({ preventScroll:true });
    }, options);
    stops.forEach((button, i) => button.addEventListener('click', () => jump(i), options));
    video.addEventListener('loadedmetadata', schedule, options);
    video.addEventListener('seeked', seek, options);
    window.addEventListener('scroll', schedule, { ...options, passive:true });
    window.addEventListener('resize', schedule, options);
    if (direct) jump(0, false);
    schedule();

    return () => {
      controls.abort();
      cancelAnimationFrame(frame);
      hall?.dispose();
      video.removeAttribute('src');
      video.load();
    };
  }

  return { render, mount };
};
