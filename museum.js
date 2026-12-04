window.BulbarriesMuseum = (zones, escape, navigate) => {
  const fallback = './gravity-scroll.mp4';
  const detail = './gravity-detail-av1.mp4';

  function render(catalogue) {
    return `<div class="exhibition">
      <section class="film-passage" aria-label="Входная сцена Bulbarries">
        <div class="film-view">
          <video class="film-motion" poster="gravity-opening.jpg" muted playsinline preload="metadata" aria-hidden="true"></video>
          <div class="film-wash" aria-hidden="true"></div>
          <h1 class="film-wordmark" id="page-title" tabindex="-1">Bulbarries<span>.by</span></h1>
          <button class="film-enter" type="button" data-enter>Войти в музей <span aria-hidden="true">↓</span></button>
        </div>
      </section>
      <section class="museum-passage" aria-label="Музей Bulbarries">
        <div class="museum-view">
          <canvas class="museum-canvas" aria-hidden="true"></canvas>
          <div class="museum-shade"></div>
          <div class="museum-labels">
            ${zones.map((zone, i) => `<article class="museum-label" data-zone="${i}" ${i ? 'hidden' : ''}>
              <p class="museum-exhibit-name">Художественный экспонат</p>
              <h2>${escape(zone.category)}</h2>
              <p class="museum-description">${escape(zone.description)}</p>
              <ul class="museum-products">${zone.products.map((product) => `<li><a href="#/catalog/${escape(product.id)}">${escape(product.name)} <span aria-hidden="true">↗</span></a></li>`).join('')}</ul>
              <a class="museum-category-link" href="#/catalog?g=${escape(zone.group)}">Весь раздел <span aria-hidden="true">↗</span></a>
            </article>`).join('')}
          </div>
          <nav class="museum-index" aria-label="Залы музея">
            ${zones.map((zone, i) => `<button type="button" data-stop="${i}" aria-label="${escape(zone.category)}" aria-pressed="${i === 0}">0${i + 1}</button>`).join('')}
          </nav>
          <p class="museum-unavailable" role="status" hidden>Трёхмерная сцена недоступна на этом устройстве.</p>
          <div class="museum-exit" aria-hidden="true"></div>
        </div>
      </section>
      <section class="exhibition-collection" aria-labelledby="collection-title">${catalogue}</section>
    </div>`;
  }

  function mount(page, direct, mountCatalogue, requestedFilter) {
    const controls = new AbortController();
    const options = { signal:controls.signal };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const filmPassage = page.querySelector('.film-passage');
    const filmView = page.querySelector('.film-view');
    const video = page.querySelector('video');
    const museumPassage = page.querySelector('.museum-passage');
    const museumView = page.querySelector('.museum-view');
    const storefront = page.querySelector('.exhibition-collection');
    const canvas = page.querySelector('canvas');
    const labels = [...page.querySelectorAll('[data-zone]')];
    const stops = [...page.querySelectorAll('[data-stop]')];
    const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
    let frame = 0;
    let hall;
    let rail;
    const railReady = import('./museum-camera.js').then((module) => {
      if (!controls.signal.aborted) {
        rail = module;
        schedule();
      }
      return module;
    });
    let pending = false;
    let active = -1;
    let videoTime = 0;
    let sourceSet = false;
    let cameraPosition;
    let catalogueMounted = false;

    function startVideo() {
      if (sourceSet || reduced) return;
      sourceSet = true;
      video.src = navigator.connection?.saveData || !video.canPlayType('video/mp4; codecs="av01.0.08M.08"')
        ? fallback : detail;
    }

    function seek() {
      if (video.readyState >= 1 && !video.seeking && Math.abs(video.currentTime - videoTime) > .035) {
        video.currentTime = videoTime;
      }
    }

    function startHall() {
      if (pending) return;
      pending = true;
      Promise.all([import('./museum-world.js'),import('./museum-exhibits.js')]).then(([world,exhibits]) => {
        if (controls.signal.aborted) return;
        hall = world.createMuseum(canvas,zones,schedule);
        labels.forEach((label,i)=>{
          label.querySelector('.museum-exhibit-name').textContent = 'Экспонат «'+exhibits.exhibitTitles[i]+'»';
        });
        schedule();
      }).catch(() => {
        if (!controls.signal.aborted) page.querySelector('.museum-unavailable').hidden = false;
      });
    }

    function catalogue() {
      if (catalogueMounted) return;
      catalogueMounted = true;
      mountCatalogue();
    }

    function travel(bounds) {
      return Math.max(1, bounds.height - museumView.offsetHeight * 1.55);
    }

    function paint() {
      frame = 0;
      const filmBounds = filmPassage.getBoundingClientRect();
      const p = clamp(-filmBounds.top / Math.max(1, filmBounds.height - filmView.offsetHeight));
      if (filmBounds.bottom > 0) startVideo();
      const title = clamp((p - .66) / .16);
      filmView.style.setProperty('--title', reduced ? 1 : title);
      filmView.style.setProperty('--wash', reduced ? .16 : clamp((p - .86) / .14));
      if (Number.isFinite(video.duration) && !reduced) {
        const duration = Math.max(0, video.duration - .125);
        videoTime = Math.min(duration, duration * (p * .915 + .085 * (1 - Math.exp(-p * 12))));
        seek();
      }

      const bounds = museumPassage.getBoundingClientRect();
      const storeBounds = storefront.getBoundingClientRect();
      if (storeBounds.top < innerHeight * 2.45) catalogue();
      document.body.classList.toggle('is-in-collection', storeBounds.top < innerHeight * .42);
      if (bounds.top < innerHeight * 1.65 && bounds.bottom > 0) startHall();
      const path = travel(bounds);
      const distance = -bounds.top;
      const progress = clamp(distance/path);
      const blend = clamp((distance - path) / Math.max(1,bounds.height-museumView.offsetHeight-path));
      museumView.style.setProperty('--exit',reduced ? 0 : blend);
      if (rail && bounds.top < innerHeight && bounds.bottom > 0) {
        const position = rail.railProgress(progress,zones.length);
        const previous = cameraPosition ?? position;
        cameraPosition = reduced ? rail.nearestStop(position,zones.length)
          : Math.abs(previous-position)<.003 ? position : previous+(position-previous)*.19;
        const view = hall?.draw(cameraPosition);
        const index = view?.index ?? rail.nearestStop(position,zones.length);
        if (index !== active) {
          active = index;
          labels.forEach((label, i) => { label.hidden = i !== active; });
          stops.forEach((button, i) => button.setAttribute('aria-pressed', i === active));
        }
        if (view) {
          const point = hall.plaque(active);
          museumView.style.setProperty('--plaque-x',clamp(point.x+(active % 2===0 ? 6 : -6),16,84)+'%');
          museumView.style.setProperty('--plaque-y',clamp(point.y,51,72)+'%');
          museumView.style.setProperty('--plaque-visible',view.attention);
          museumView.classList.toggle('is-facing-exhibit',view.attention>.15);
          if (!reduced && cameraPosition !== position) schedule();
        }
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    async function jump(index, smooth = true) {
      const timing = index == null ? null : await railReady;
      if (controls.signal.aborted) return;
      const bounds = museumPassage.getBoundingClientRect();
      window.scrollTo({
        top:window.scrollY + bounds.top + travel(bounds)*(timing ? timing.stopProgress(index,zones.length) : 0),
        behavior:!reduced && smooth ? 'smooth' : 'instant'
      });
    }

    page.querySelector('[data-enter]').addEventListener('click', () => {
      jump(null);
      stops[0].focus({ preventScroll:true });
    }, options);
    stops.forEach((button, i) => button.addEventListener('click', () => jump(i), options));
    canvas.addEventListener('click',(event)=>{
      const id = hall?.pick(event.clientX,event.clientY);
      if (id) navigate('#/catalog/'+id);
    },options);
    canvas.addEventListener('pointermove',(event)=>{
      canvas.style.cursor = hall?.pick(event.clientX,event.clientY) ? 'pointer' : '';
    },options);
    video.addEventListener('loadedmetadata', schedule, options);
    video.addEventListener('seeked', seek, options);
    video.addEventListener('error',()=>{
      if (video.getAttribute('src')===detail) video.src = fallback;
    },options);
    window.addEventListener('scroll', schedule, { ...options, passive:true });
    window.addEventListener('resize', schedule, options);
    if (requestedFilter) {
      catalogue();
      storefront.scrollIntoView();
    } else if (direct) jump(null, false);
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
