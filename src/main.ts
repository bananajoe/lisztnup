import './style.css';
import index from '../print/card-preview-index.json';
import examples from '../print/example-codes.json';
import { resolvePreview } from './preview';

function get<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: ${id}`);
  return element as T;
}

const form = get<HTMLFormElement>('lookup');
const manual = get<HTMLDetailsElement>('manual');
const input = get<HTMLInputElement>('code');
const sample = get<HTMLButtonElement>('sample');
const scan = get<HTMLButtonElement>('scan');
const scanLabel = get('scan-label');
const scanStatus = get('scan-status');
const scanStage = get('scan-stage');
const video = get<HTMLVideoElement>('camera');
const audio = get<HTMLAudioElement>('audio');
const status = get('status');
const player = get('player');
const play = get<HTMLButtonElement>('play');
const playLabel = get('play-label');
const replay = get<HTMLButtonElement>('replay');
const stop = get<HTMLButtonElement>('stop');
const retry = get<HTMLButtonElement>('retry');
const reveal = get<HTMLButtonElement>('reveal');
const answer = get('answer');
const answerComposer = get('answer-composer');
const answerWork = get('answer-work');
const answerYear = get('answer-year');

type Answer = { code: string; composer: string; work: string; year: number };
let answers: Promise<Map<string, Answer>> | undefined;
function loadAnswers() {
  answers ??= import('./deck.json').then(({ default: deck }) =>
    new Map((deck.cards as Answer[]).map((entry) => [entry.code, entry])));
  return answers;
}

function hideAnswer() {
  answer.hidden = true;
  reveal.hidden = false;
}

async function showAnswer() {
  if (!card) return;
  const current = card;
  try {
    const entry = (await loadAnswers()).get(current.code);
    if (card !== current || !entry) return;
    answerComposer.textContent = entry.composer;
    answerWork.textContent = entry.work;
    answerYear.textContent = String(entry.year);
    answer.hidden = false;
    reveal.hidden = true;
  } catch (error) {
    answers = undefined;
    console.warn('Could not load the answer:', error);
  }
}

type Card = { code: string; deezerIds: number[] };
const cards = new Map(Object.entries(index).map(([code, deezerIds]) => [code, { code, deezerIds }]));
let card: Card | undefined;
let lookup: AbortController | undefined;
let attempt = 0;
let cameraRun = 0;
let scanning = false;
let stream: MediaStream | undefined;
let frame = 0;

function showScanStatus(message: string) {
  scanStatus.textContent = message;
  scanStatus.hidden = !message;
}

function showPlaybackState(playing: boolean) {
  play.toggleAttribute('data-playing', playing);
  playLabel.textContent = playing ? 'Pause' : 'Play';
}

function controls(ready: boolean) {
  play.disabled = replay.disabled = stop.disabled = !ready;
  showPlaybackState(false);
}

function clearAudio() {
  controls(false);
  audio.pause();
  if (audio.hasAttribute('src')) {
    audio.removeAttribute('src');
    audio.load();
  }
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

async function prepare(next: Card, start = 0) {
  lookup?.abort();
  const current = new AbortController();
  lookup = current;
  clearAudio();
  retry.hidden = true;
  status.textContent = start
    ? `Trying another recording for ${next.code}…`
    : `Card ${next.code} found. Contacting Deezer…`;
  const ids = next.deezerIds.slice(0, 4);
  let lookupFailed = false;
  for (let index = start; index < ids.length; index++) {
    try {
      const preview = await resolvePreview(ids[index], current.signal);
      if (current.signal.aborted) return;
      if (!preview) continue;
      attempt = index;
      if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Mystery track' });
      }
      audio.src = preview;
      controls(true);
      status.textContent = `Card ${next.code} ready. Tap Play to listen.`;
      return;
    } catch (error) {
      if (current.signal.aborted) return;
      console.warn(`Preview lookup failed for ${next.code}:`, error);
      lookupFailed = true;
      break;
    }
  }
  retry.hidden = false;
  status.textContent = !navigator.onLine
    ? 'You’re offline. Reconnect and retry.'
    : lookupFailed
      ? 'Could not reach Deezer. Check whether your network allows music streaming, then retry.'
      : 'No playable Deezer preview is available for this card. Retry or choose another card.';
}

function select(value: string) {
  const code = value.trim().toUpperCase().replace(/^LUP1:/, '');
  const next = /^[2-9A-HJ-NP-Z]{7}$/.test(code) ? cards.get(code) : undefined;
  if (!next) {
    showScanStatus('Card not found. Check the seven-character code or scan a tabletop card.');
    return false;
  }

  card = next;
  stopCamera();
  showScanStatus('');
  input.value = '';
  manual.open = false;
  player.hidden = false;
  hideAnswer();
  reveal.disabled = false;
  void prepare(next);
  if (player.getBoundingClientRect().top < 0 || play.getBoundingClientRect().bottom > window.innerHeight) {
    player.scrollIntoView({ block: 'start' });
  }
  return true;
}

async function startAudio(fromBeginning: boolean) {
  const current = lookup;
  if (play.disabled || !current) return;
  try {
    if (fromBeginning) audio.currentTime = 0;
    status.textContent = 'Starting audio…';
    await audio.play();
  } catch (error) {
    if (lookup !== current || current.signal.aborted) return;
    if (error instanceof DOMException && error.name === 'AbortError') return;
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      status.textContent = 'The browser blocked playback. Tap Play again.';
    } else if (audio.hasAttribute('src') && card) {
      void prepare(card, attempt + 1);
    }
  }
}

function stopCamera() {
  cameraRun++;
  scanning = false;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  video.srcObject = null;
  scanStage.hidden = true;
  scan.setAttribute('aria-expanded', 'false');
  scanLabel.textContent = card ? 'Scan next card' : 'Scan a card';
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showScanStatus(window.isSecureContext
      ? 'Camera access isn’t available here. Open the player in Safari or Chrome, or type the card code.'
      : 'Camera scanning needs HTTPS or localhost. You can still type the card code.');
    return;
  }
  const run = ++cameraRun;
  scanning = true;
  scanLabel.textContent = 'Close camera';
  showScanStatus('Allow camera access, then point it at the card’s QR code.');
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
    if (cameraRun !== run) {
      camera.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = camera;
    video.srcObject = camera;
    scanStage.hidden = false;
    scan.setAttribute('aria-expanded', 'true');
    const { default: decode } = await import('jsqr');
    if (cameraRun !== run) return;
    await video.play();
    if (cameraRun !== run) return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable');
    let last = 0;
    function read(now: number) {
      if (now - last >= 120 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && context) {
        last = now;
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.round(video.videoWidth * scale);
        const height = Math.round(video.videoHeight * scale);
        if (width && height) {
          canvas.width = width;
          canvas.height = height;
          context.drawImage(video, 0, 0, width, height);
          const image = context.getImageData(0, 0, width, height);
          const qr = decode(image.data, width, height, { inversionAttempts: 'dontInvert' });
          if (qr) {
            if (qr.data.startsWith('LUP1:')) {
              if (select(qr.data)) return;
            } else {
              showScanStatus('That isn’t a QR code for Hör mal wer da donnert.');
            }
          }
        }
      }
      frame = requestAnimationFrame(read);
    }
    frame = requestAnimationFrame(read);
  } catch (error) {
    if (cameraRun !== run) return;
    console.warn('Camera unavailable:', error);
    stopCamera();
    showScanStatus('Camera unavailable. Check permissions or type the card code.');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  select(input.value);
});
let sampleIndex = 0;
sample.onclick = () => {
  if (select(examples[sampleIndex++ % examples.length])) {
    const menu = sample.closest('details');
    if (menu) menu.open = false;
  }
};
scan.onclick = () => {
  if (scanning) {
    stopCamera();
    showScanStatus('Camera closed. You can type a card code.');
  } else {
    void startCamera();
  }
};
play.onclick = () => audio.paused ? void startAudio(false) : audio.pause();
replay.onclick = () => void startAudio(true);
stop.onclick = () => {
  audio.pause();
  audio.currentTime = 0;
  status.textContent = 'Stopped. Tap Play to start again.';
};
reveal.onclick = () => void showAnswer();
retry.onclick = () => { if (card) void prepare(card); };
audio.addEventListener('play', () => { if (!audio.paused && !play.disabled) showPlaybackState(true); });
audio.addEventListener('playing', () => {
  if (!audio.paused) status.textContent = 'Playing the mystery track.';
});
audio.addEventListener('pause', () => {
  if (!audio.paused) return;
  showPlaybackState(false);
  if (!play.disabled && audio.currentTime > 0 && !audio.ended) status.textContent = 'Paused. Tap Play to continue.';
});
audio.addEventListener('ended', () => {
  audio.currentTime = 0;
  showPlaybackState(false);
  status.textContent = 'Preview ended. Tap Play to listen again.';
});
audio.addEventListener('error', () => {
  if (audio.error && audio.hasAttribute('src') && card) void prepare(card, attempt + 1);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
window.addEventListener('pagehide', () => {
  stopCamera();
  lookup?.abort();
  audio.pause();
});

scan.disabled = sample.disabled = input.disabled = get<HTMLButtonElement>('load').disabled = false;
get('startup-notice').hidden = true;
