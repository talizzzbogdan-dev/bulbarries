window.BulbarriesMuseum = (zones, escape, navigate) => {
  const fallback = './gravity-scroll.mp4';
  const detail = './gravity-detail-av1.mp4';
  const portrait = './gravity-mobile.mp4';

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
    const portraitMode = matchMedia('(max-width: 767px) and (orientation: portrait)');
    const mobileMode = matchMedia('(max-width: 767px)');
    let portraitScreen = portraitMode.matches;
    const filmPassage = page.querySelector('.film-passage');
    const filmView = page.querySelector('.film-view');
    const video = page.querySelector('video');
    const museumPassage = page.querySelector('.museum-passage');
    const museumView = page.querySelector('.museum-view');
    const storefront = page.querySelector('.exhibition-collection');
    let canvas = page.querySelector('canvas');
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
    let hallPromise;
    let hallModules;
    let hallFailed = false;
    let buildingHall = false;
    let active = -1;
    let videoTime = 0;
    let sourceSet = false;
    let seekingAllowed = false;
    let lastSeek = -Infinity;
    let seekTimer = 0;
    let cameraNeedsPaint = true;
    let cameraPosition;
    let catalogueMounted = false;

    if (portraitScreen) video.poster = './gravity-mobile-opening.jpg';

    function startVideo() {
      if (sourceSet || reduced) return;
      sourceSet = true;
      video.src = portraitScreen ? portrait
        : navigator.connection?.saveData || !video.canPlayType('video/mp4; codecs="av01.0.08M.08"')
          ? fallback : detail;
    }

    function cancelSeek() {
      clearTimeout(seekTimer);
      seekTimer = 0;
      seekingAllowed = false;
    }

    function releaseVideo() {
      cancelSeek();
      if (!sourceSet) return;
      sourceSet = false;
      video.removeAttribute('src');
      video.load();
    }

    function seek() {
      if (!seekingAllowed || document.hidden || video.readyState < 1 || video.seeking
          || Math.abs(video.currentTime-videoTime) < .022) return;
      const now = performance.now();
      const wait = (mobileMode.matches ? 48 : 36) - (now-lastSeek);
      if (wait > 0) {
        if (!seekTimer) seekTimer = setTimeout(() => { seekTimer = 0; seek(); },wait);
        return;
      }
      lastSeek = now;
      video.currentTime = videoTime;
    }

    function prepareHall() {
      if (hallPromise) return;
      hallPromise = Promise.all([import('./museum-world.js'),import('./museum-exhibits.js')])
        .then((modules) => {
          if (controls.signal.aborted) return;
          hallModules = modules;
          schedule();
        }).catch(showMuseumFallback);
    }

    function showMuseumFallback() {
      hallFailed = true;
      if (!controls.signal.aborted) page.querySelector('.museum-unavailable').hidden = false;
    }

    function createHall() {
      if (hall || buildingHall || !hallModules || hallFailed || document.hidden) return;
      buildingHall = true;
      const [world,exhibits] = hallModules;
      world.createMuseum(canvas,zones,() => {
        cameraNeedsPaint = true;
        schedule();
      }).then((model)=>{
        if (controls.signal.aborted) {
          model.dispose();
          return;
        }
        hall = model;
        cameraNeedsPaint = true;
        labels.forEach((label,i)=>{
          label.querySelector('.museum-exhibit-name').textContent = 'Экспонат «'+exhibits.exhibitTitles[i]+'»';
        });
        schedule();
      }).catch(showMuseumFallback).finally(()=>{buildingHall=false;});
    }

    function releaseHall(replaceCanvas) {
      if (!hall) return;
      hall.dispose();
      hall = undefined;
      cameraPosition = undefined;
      if (replaceCanvas) {
        const next = canvas.cloneNode(false);
        next.removeAttribute('width');
        next.removeAttribute('height');
        canvas.replaceWith(next);
        canvas = next;
      }
    }

    function catalogue() {
      if (catalogueMounted) return;
      catalogueMounted = true;
      mountCatalogue();
    }

    function travel(bounds) {
      return Math.max(1, bounds.height - museumView.offsetHeight * 1.55);
    }

    function paint(stamp) {
      frame = 0;
      if (document.hidden) return;

      // Read the three section positions before mutating their presentation.
      const filmBounds = filmPassage.getBoundingClientRect();
      const filmHeight = filmView.offsetHeight;
      const bounds = museumPassage.getBoundingClientRect();
      const storeBounds = storefront.getBoundingClientRect();
      const p = clamp(-filmBounds.top / Math.max(1, filmBounds.height-filmHeight));

      if (filmBounds.bottom > -innerHeight*.65 && filmBounds.top < innerHeight) startVideo();
      else if (filmBounds.bottom < -innerHeight*1.7) releaseVideo();
      const title = portraitScreen ? clamp((p - .79) / .075) : clamp((p - .66) / .16);
      if (portraitScreen) {
        filmView.classList.toggle('is-mobile-enter-visible', reduced || p > .875);
        filmView.style.setProperty('--mobile-enter',reduced ? 1 : clamp((p-.875)/.035));
      }
      filmView.style.setProperty('--title', reduced ? 1 : title);
      filmView.style.setProperty('--wash', reduced ? .16 : portraitScreen ? clamp((p-.94)/.06) : clamp((p-.86)/.14));
      if (p < .997 && filmBounds.bottom > 0 && !reduced) {
        seekingAllowed = true;
        if (Number.isFinite(video.duration)) {
          const duration = Math.max(0,video.duration-.125);
          const time = Math.min(duration,duration*(p*.915+.085*(1-Math.exp(-p*12))));
          videoTime = Math.floor(time*24+.5)/24;
          seek();
        }
      } else cancelSeek();

      if (storeBounds.top < innerHeight*(mobileMode.matches ? 1.45 : 2.45)) catalogue();
      document.body.classList.toggle('is-in-collection', storeBounds.top < innerHeight*.42);
      if (bounds.top < innerHeight*1.75 && bounds.bottom > 0) prepareHall();
      // Start GPU work only after the video has reached its washed-out handoff.
      if (bounds.top < innerHeight && bounds.bottom > 0 && !seekingAllowed && !video.seeking) createHall();
      if (bounds.bottom < -innerHeight*1.5 || bounds.top > innerHeight*2.7) releaseHall(true);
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
        const needsRender = cameraNeedsPaint || previous !== cameraPosition;
        if (needsRender) cameraNeedsPaint = false;
        const view = hall && needsRender ? hall.draw(cameraPosition,stamp) : undefined;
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
      if (!frame && !document.hidden && !controls.signal.aborted) frame = requestAnimationFrame(paint);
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
    museumView.addEventListener('click',(event)=>{
      if (event.target !== canvas) return;
      const id = hall?.pick(event.clientX,event.clientY);
      if (id) navigate('#/catalog/'+id);
    },options);
    museumView.addEventListener('pointermove',(event)=>{
      if (event.target !== canvas || event.pointerType === 'touch') return;
      canvas.style.cursor = hall?.pick(event.clientX,event.clientY) ? 'pointer' : '';
    },options);
    video.addEventListener('loadedmetadata', schedule, options);
    video.addEventListener('seeked', () => {
      if (seekingAllowed) seek();
      else schedule();
    }, options);
    video.addEventListener('error',()=>{
      if (sourceSet && !portraitScreen && video.getAttribute('src')!==fallback) video.src = fallback;
    },options);
    window.addEventListener('scroll', schedule, { ...options, passive:true });
    portraitMode.addEventListener('change', (event) => {
      portraitScreen = event.matches;
      video.poster = portraitScreen ? './gravity-mobile-opening.jpg' : './gravity-opening.jpg';
      releaseVideo();
      lastSeek = -Infinity;
      schedule();
    },options);
    window.addEventListener('resize', () => {
      cameraNeedsPaint = true;
      schedule();
    }, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        cancelSeek();
        video.pause();
      } else {
        cameraNeedsPaint = true;
        schedule();
      }
    }, options);
    if (requestedFilter) {
      catalogue();
      storefront.scrollIntoView();
    } else if (direct) jump(null, false);
    schedule();

    return () => {
      controls.abort();
      cancelAnimationFrame(frame);
      releaseHall(false);
      releaseVideo();
    };
  }

  return { render, mount };
};
