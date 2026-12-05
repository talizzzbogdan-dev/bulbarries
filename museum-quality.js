const profiles = [
  {name:'HIGH',dpr:1.55,roomShadows:true},
  {name:'BALANCED',dpr:1.34,roomShadows:true},
  {name:'LITE',dpr:1.34,roomShadows:false}
];

export function renderQuality(onChange,{desktop=false}={}) {
  let profile = desktop ? 0 : 1;
  let emergency = 0;
  let previousStamp, previousPosition;
  let samples = 0, slower = 0, fast = 0;
  let slowWindows = 0, fastWindows = 0;
  let pending;
  let timer;
  let lastChange = -Infinity;

  function current() {
    const settings = profiles[profile];
    if (desktop) return { ...settings, roomShadows:profile===0, dpr:[1.6,1.36,1.16][emergency] };
    return { ...settings, dpr:emergency ? [1.34,1.18,1.02][emergency] : settings.dpr };
  }

  function applyAtRest() {
    timer = setTimeout(() => {
      timer = undefined;
      if (!pending) return;
      if (document.hidden) {
        pending = undefined;
        return;
      }
      ({profile,emergency}=pending);
      pending = undefined;
      lastChange = performance.now();
      onChange(current());
    },280);
  }

  function sample(position,stamp) {
    const delta = stamp-previousStamp;
    const moving = Math.abs(position-previousPosition)>.001;
    previousStamp=stamp;
    previousPosition=position;
    if (pending && moving) {
      clearTimeout(timer);
      applyAtRest();
    }
    if (!moving || delta>230 || delta<5) {
      samples=slower=fast=0;
      return;
    }
    if (pending || stamp-lastChange<5000) return;
    if (delta>30) slower++;
    if (delta<20) fast++;
    if (++samples<24) return;
    slowWindows = slower>=6 ? slowWindows+1 : 0;
    fastWindows = fast>=22 ? fastWindows+1 : 0;
    samples=slower=fast=0;
    if (slowWindows>=2) {
      // Keep BALANCED's resolution on LITE until shadow savings have been measured.
      if (profile<2) pending={profile:profile+1,emergency:0};
      else if (emergency<2) pending={profile,emergency:emergency+1};
    } else if (fastWindows>=4) {
      if (emergency) pending={profile,emergency:emergency-1};
      else if (profile>0) pending={profile:profile-1,emergency:0};
    }
    if (pending) {
      slowWindows=fastWindows=0;
      applyAtRest();
    }
  }

  return {current,sample,dispose(){clearTimeout(timer);pending=undefined;}};
}
