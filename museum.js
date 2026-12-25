window.BulbarriesMuseum = (zones, escape, navigate) => {
  const fallback = './gravity-scroll.mp4';
  const detail = './gravity-detail-av1.mp4';
  const portrait = './gravity-mobile.mp4';

  function render(catalogue) {
    const opening = matchMedia('(max-width: 767px) and (orientation: portrait)').matches
      ? 'gravity-mobile-opening.jpg' : 'gravity-opening.jpg';
    return `<div class="exhibition">
      <section class="film-passage" aria-label="Входная сцена Bulbarries">
        <div class="film-view">
          <video class="film-motion" poster="${opening}" muted playsinline preload="metadata" aria-hidden="true"></video>
          <div class="film-wash" aria-hidden="true"></div>
          <h1 class="film-wordmark" id="page-title" tabindex="-1">Bulbarries<span>.by</span></h1>
          <button class="film-enter" type="button" data-enter>Войти в музей <span aria-hidden="true">↓</span></button>
        </div>
      </section>
      <section class="museum-passage" aria-label="Музей Bulbarries">
        <div class="museum-view">
          <canvas class="museum-canvas" aria-hidden="true"></canvas>
          <p class="museum-preparing" role="status" hidden>Подготавливаем музей…</p>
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
    let easedTime;
    let animationStamp;
    let frameTicket;
    let displayedTime;
    let handoffTimer;
    let startupTimer;
    let firstSettled = false;
    let lastInput = -Infinity;
    let phaseCanPrepare = false;
    const loading = page.querySelector('.museum-preparing');
    let sourceSet = false;
    let seekingAllowed = false;
    let lastSeek = -Infinity;
    let seekTimer = 0;
    let cameraNeedsPaint = true;
    let cameraPosition;
    let catalogueMounted = false;

    if (!direct && !requestedFilter) {
      // The first browser paint has a local poster and functional navigation.
      startupTimer = setTimeout(() => { firstSettled=true;schedule(); },400);
    }
    const constrainedNetwork = navigator.connection?.saveData ||
      /(^|-)2g|3g/.test(navigator.connection?.effectiveType || '');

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
      if (frameTicket != null) video.cancelVideoFrameCallback?.(frameTicket);
      frameTicket = undefined;
      easedTime = displayedTime = animationStamp = undefined;
      video.removeAttribute('src');
      video.load();
    }

    function seek() {
      if (!seekingAllowed || document.hidden || video.readyState < 1 || video.seeking
          || Math.abs(video.currentTime-videoTime) < .022) return;
      const now = performance.now();
      const wait = 1000/24 - (now-lastSeek);
      if (wait > 0) {
        if (!seekTimer) seekTimer = setTimeout(() => { seekTimer = 0; seek(); },wait);
        return;
      }
      lastSeek = now;
      video.currentTime = videoTime;
      if (frameTicket == null && video.requestVideoFrameCallback) {
        frameTicket = video.requestVideoFrameCallback((_,frameInfo)=>{
          frameTicket = undefined;
          displayedTime = frameInfo.mediaTime;
          if (seekingAllowed) schedule();
        });
      }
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
      if (hall || buildingHall || !hallModules || hallFailed || document.hidden ||
          !phaseCanPrepare || video.seeking) return;
      buildingHall = true;
      const [world,exhibits] = hallModules;
      const backgroundStep = async () => {
        // Keep normal build pacing; avoid busy polling while hidden or away from the hall.
        await new Promise(resolve=>setTimeout(resolve,32));
        while (!controls.signal.aborted && (document.hidden || video.seeking || !phaseCanPrepare)) {
          await new Promise(resolve=>setTimeout(resolve,160));
        }
        if (controls.signal.aborted) throw controls.signal.reason;
      };
      world.createMuseum(canvas,zones,() => {
        cameraNeedsPaint = true;
        schedule();
      },backgroundStep,controls.signal).then(async (model)=>{
        if (controls.signal.aborted) {
          model.dispose();
          return;
        }
        try {
          const bounds = museumPassage.getBoundingClientRect();
          const index = rail?.nearestStop(rail.railProgress(clamp(-bounds.top/travel(bounds)),zones.length),zones.length) ?? 0;
          await model.warm(index);
        } catch (error) {
          model.dispose();
          throw error;
        }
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
      }).catch(()=>{if (!controls.signal.aborted) showMuseumFallback();}).finally(()=>{buildingHall=false;schedule();});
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

      if (filmBounds.bottom > -innerHeight*.65 && filmBounds.top < innerHeight && p<.997 && (firstSettled || p>0)) startVideo();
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
          const interval = Math.min(42,Math.max(1,stamp-(animationStamp ?? stamp-16)));
          animationStamp = stamp;
          easedTime ??= displayedTime ?? video.currentTime;
          const delta = time-easedTime;
          const step = interval/1000*5.2;
          easedTime = Math.abs(delta)<.035 ? time :
            easedTime + clamp(delta*(1-Math.exp(-interval/115)),-step,step);
          videoTime = Math.round(easedTime*24)/24;
          seek();
          if (easedTime!==time) schedule();
        }
      } else {
        cancelSeek();
        animationStamp = undefined;
      }

      if (storeBounds.top < innerHeight*(mobileMode.matches ? 1.45 : 2.45)) catalogue();
      document.body.classList.toggle('is-in-collection', storeBounds.top < innerHeight*.42);
      const approaching = bounds.top < innerHeight*1.75 && bounds.bottom>0;
      const visible = bounds.top < innerHeight && bounds.bottom>0;
      if ((firstSettled && !constrainedNetwork && p===0) || approaching) prepareHall();
      phaseCanPrepare = bounds.bottom>0 && ((visible && p>=.997) ||
        (approaching && p>.90 && stamp-lastInput>275 && !video.seeking &&
         (!seekingAllowed || Math.abs(videoTime-video.currentTime)<.045)));
      if (phaseCanPrepare) createHall();
      if (approaching && !hall && !hallFailed && !handoffTimer) {
        handoffTimer=setTimeout(()=>{handoffTimer=0;schedule();},200);
      }
      if (bounds.bottom < -innerHeight*2.5) releaseHall(true);
      loading.hidden = !visible || !!hall || hallFailed || bounds.top>innerHeight*.7;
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
    window.addEventListener('scroll', () => {
      lastInput=performance.now();
      schedule();
    }, { ...options, passive:true });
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
      clearTimeout(startupTimer);
      clearTimeout(handoffTimer);
      releaseHall(false);
      releaseVideo();
    };
  }

  return { render, mount };
};
