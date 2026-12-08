// turntable: the tonearm lifts, swings and lowers; the platter spins up and coasts down;
// music starts when the needle lands, and the arm creeps inward as the song plays
const arm = document.querySelector('.tonearm__arm');
const audio = document.querySelector('.tonearm audio');
const status = document.querySelector('.tonearm__status');
const song = status.parentElement.firstChild.textContent.trim();   // the caption's song name

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const REST = 0, LEAD_IN = 9.5, RUN_OUT = 23.1;   // arm angles (deg): on the rest, outer groove, inner groove
const LIFT_MS = 300, SWING_MS = 1000;           // match the .tonearm__arm transitions in vinyl.css
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// 33⅓ rpm = 1.8 s a turn; playbackRate 0..1 is how fast the platter is going
const spin = document.querySelector('.deck__spin').animate([{ rotate: '0turn' }, { rotate: '1turn' }], { duration: 1800, iterations: Infinity });
spin.playbackRate = 0;
let rampFrame = 0;
const rampSpin = (to, ms) => {
  cancelAnimationFrame(rampFrame);
  if (reduce) return;
  const from = spin.playbackRate, t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    spin.playbackRate = from + (to - from) * (1 - (1 - k) ** 2);   // ease-out, like a motor or a coasting platter
    if (k < 1) rampFrame = requestAnimationFrame(step);
  };
  rampFrame = requestAnimationFrame(step);
};

const setAngle = (deg) => arm.style.setProperty('--angle', `${deg}deg`);
const trackAngle = () => LEAD_IN + (audio.duration ? audio.currentTime / audio.duration : 0) * (RUN_OUT - LEAD_IN);
const setDown = (down) => {
  document.body.dataset.vinyl = down ? 'on' : 'off';
  arm.setAttribute('aria-pressed', String(down));
  arm.setAttribute('aria-label', `${down ? '抬起唱针，暂停' : '放下唱针，播放'} ${song}`);
};

let moving = false, down = false, failed = false;

// a source that never answers raises no error, so after the needle lands give each source a deadline
const LOAD_TIMEOUT_MS = 12000;
const sources = [...audio.querySelectorAll('source')].map((s) => s.src);
let watchdog = 0;
const sounding = () => !audio.paused && !audio.muted && audio.readyState >= 3;
// AbortError only means a newer load or pause cut this play() short; the watchdog covers it if nothing follows
const play = () => audio.play().catch((e) => { if (e.name !== 'AbortError') fail(); });
function watch() {
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (!down || sounding()) return;
    const next = sources[Math.max(0, sources.indexOf(audio.currentSrc)) + 1];
    if (!next) return fail();
    audio.src = next;   // overrides the <source> list; errors now fire on the <audio> itself
    play(); watch();
  }, LOAD_TIMEOUT_MS);
}

async function drop() {
  failed = false;
  down = true; setDown(true);
  status.textContent = ' · 加载中';
  const resumeAt = audio.currentTime;
  // play() inside the click so every browser allows sound; muted until the needle lands
  audio.muted = true;
  play();
  rampSpin(1, 900);
  arm.classList.add('is-lifted'); await wait(LIFT_MS);
  setAngle(trackAngle()); await wait(SWING_MS);
  arm.classList.remove('is-lifted'); await wait(LIFT_MS);
  if (failed) return lift();
  // rewind what the muted lead-in played; before metadata some browsers throw on a seek
  if (audio.readyState && audio.currentTime > resumeAt) audio.currentTime = resumeAt;
  audio.muted = false;
  if (sounding()) status.textContent = '';
  if (audio.paused) play();   // the first play() was interrupted
  watch();
}

async function lift() {
  clearTimeout(watchdog);
  down = false; setDown(false);
  arm.classList.add('is-lifted');
  audio.pause();   // the sound stops as the stylus leaves the groove
  await wait(LIFT_MS);
  setAngle(REST); rampSpin(0, 2400);
  await wait(SWING_MS);
  arm.classList.remove('is-lifted');
}

const move = async (fn) => {
  if (moving) return;
  moving = true;
  try { await fn(); } finally { moving = false; }
};

function fail() {
  failed = true;
  status.textContent = ' · 暂时放不了';
  if (down && !moving) move(lift);
}

arm.addEventListener('click', () => move(down ? lift : drop));
audio.addEventListener('playing', () => { if (!audio.muted) status.textContent = ''; });
audio.addEventListener('timeupdate', () => { if (down && !moving) setAngle(trackAngle()); });
audio.addEventListener('ended', () => { audio.currentTime = 0; move(lift); });
// paused from outside (media keys, OS controls): put the arm back too
audio.addEventListener('pause', () => { if (down && !moving && !audio.ended) move(lift); });
// with <source> children the browser falls through them on its own; only the last one failing means nothing can play
audio.querySelector('source:last-of-type').addEventListener('error', fail);
audio.addEventListener('error', fail);   // a src set by the watchdog failed
