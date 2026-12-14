const overlay = document.querySelector('.moon-overlay');
const landing = document.querySelector('.moon-scroll');
const motion = matchMedia('(prefers-reduced-motion:no-preference)');
const timelineEnd = 2260;
const exitDistance = 14;
let cues = [];
let outsideOpening = false;
let wantVisible = true;
let entering = true;
let exitTimer;

function playIfReady() {
  if (!cues.length || entering === wantVisible ||
      (wantVisible && cues.some(cue => cue.playState !== 'finished'))) return;
  entering = wantVisible;
  overlay.inert = !entering;
  for (const cue of cues) {
    cue.playbackRate = entering ? 1 : -1.6;
    cue.play();
  }
}

function openingOffset() {
  const travel = landing.offsetHeight - overlay.clientHeight;
  return travel > 0 ? -landing.getBoundingClientRect().top : 0;
}

function updateOpening() {
  if (!cues.length) return;
  const offset = openingOffset();
  if (!outsideOpening && offset >= exitDistance) {
    outsideOpening = true;
    exitTimer = setTimeout(() => {
      wantVisible = false;
      playIfReady();
    }, 80);
  } else if (outsideOpening && offset <= 4) {
    outsideOpening = false;
    clearTimeout(exitTimer);
    wantVisible = true;
    playIfReady();
  }
}

function setupOpening() {
  clearTimeout(exitTimer);
  cues.forEach(cue => cue.cancel());
  cues = [];
  overlay.inert = false;
  if (!motion.matches) return;
  outsideOpening = openingOffset() >= exitDistance;
  wantVisible = entering = !outsideOpening;
  overlay.inert = outsideOpening;

  // Equal end times keep the stagger intact when the entire sequence plays backward.
  function cue(element, frames, delay, duration, easing) {
    const animation = element.animate(frames, {
      delay, duration, easing, endDelay:timelineEnd-delay-duration, fill:'both'
    });
    if (outsideOpening) {
      animation.playbackRate = -1;
      animation.finish();
    }
    animation.onfinish = playIfReady;
    cues.push(animation);
  }
  function credit(selector, delay, duration, x, y) {
    cue(overlay.querySelector(selector), [
      {opacity:0, transform:`translate(${x}px,${y}px)`},
      {opacity:1, transform:'translate(0,0)'}
    ], delay, duration, 'cubic-bezier(.16,.78,.21,1)');
  }
  cue(overlay, [{'--moon-reveal':'0'}, {'--moon-reveal':'1'}], 0, 1250, 'cubic-bezier(.18,.7,.24,1)');
  credit('.site-header', 0, 360, 0, -4);
  credit('#kicker', 60, 920, -12, 0);
  credit('#headline > span:first-child', 220, 920, 0, 24);
  credit('#headline > span:last-child', 510, 1060, -9, 32);
  credit('.summary p:first-child', 810, 920, 0, 14);
  credit('.summary p:last-child', 1010, 920, 0, 10);
  credit('.actions a:first-child', 1150, 920, 0, 9);
  credit('.actions a:last-child', 1340, 920, -8, 9);
}

setupOpening();
motion.addEventListener('change', setupOpening);
addEventListener('scroll', updateOpening, {passive:true});
new ResizeObserver(updateOpening).observe(landing);
const dialog = document.querySelector('dialog');
const player = dialog.querySelector('.dialog-body');
document.querySelector('.reel').addEventListener('click', () => {
  dialog.setAttribute('aria-label','Snack Studio reel');
  player.innerHTML='<video controls playsinline autoplay aria-label="Snack Studio reel" src="/layout/case-study-30s.mp4"></video>';
  dialog.showModal();
});
dialog.querySelector('.close').onclick = () => dialog.close();
dialog.addEventListener('close', () => player.replaceChildren());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
