const get = id => document.getElementById(id);
const video = get('camera');
const enable = get('enable');
const disable = get('disable');
const status = get('camera-status');
const previous = get('previous');
const next = get('next');
const slides = [
  ['Gesture to Macro', 'A webcam recognizes a hand pose and triggers an action in the presentation.'],
  ['Recognition', 'The webcam classifier scores each gesture. The demo looks for one raised hand and a score above 75%.'],
  ['Command timing', 'Hold the same gesture for 300 milliseconds. The demo waits for you to release it before accepting another command.'],
  ['Browser controls', 'This demo changes slides on this page. The GTM macOS project also maps gestures to system-level macros.'],
];
const commands = {
  Thumb_Up: ['Thumbs up', () => showSlide(index + 1)],
  Thumb_Down: ['Thumbs down', () => showSlide(index - 1)],
  Open_Palm: ['Open palm', () => stopCamera('Camera off after open-palm command.')],
};

let index = 0;
let recognizerPromise;
let recognizer;
let stream;
let frame = 0;
let request = 0;
let lastVideoTime;
let pending;
let heldSince;
let lastCommand;
let lastSentAt;
let neutralSince;

function showSlide(target) {
  index = Math.max(0, Math.min(slides.length - 1, target));
  get('slide-count').textContent = 'Slide ' + (index + 1) + ' of ' + slides.length;
  get('slide-title').textContent = slides[index][0];
  get('slide-description').textContent = slides[index][1];
  previous.disabled = index === 0;
  next.disabled = index === slides.length - 1;
}

function loadRecognizer() {
  if (!recognizerPromise) {
    const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
    recognizerPromise = import(base + '/vision_bundle.mjs').then(async ({ FilesetResolver, GestureRecognizer }) => {
      const files = await FilesetResolver.forVisionTasks(base + '/wasm');
      return GestureRecognizer.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
        },
        runningMode: 'VIDEO',
        numHands: 2,
      });
    }).catch(error => {
      recognizerPromise = null;
      throw error;
    });
  }
  return recognizerPromise;
}

function stopCamera(message = 'Camera off.') {
  request++;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  video.hidden = true;
  get('camera-placeholder').hidden = false;
  enable.disabled = false;
  disable.disabled = true;
  status.textContent = message;
}

function classify(now) {
  if (!stream) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    let result;
    try {
      result = recognizer.recognizeForVideo(video, now);
    } catch {
      stopCamera('Gesture detection stopped. Enable the camera to retry.');
      return;
    }
    const gesture = result.gestures.length === 1 ? result.gestures[0][0] : null;
    const name = gesture?.score >= .75 ? gesture.categoryName : null;
    const command = commands[name];
    if (!command) {
      pending = null;
      neutralSince ??= now;
      if (now - neutralSince >= 300) lastCommand = null;
    } else {
      neutralSince = null;
      if (pending !== name) {
        pending = name;
        heldSince = now;
      }
      if (now - heldSince >= 300 && !lastCommand && now - lastSentAt >= 700) {
        lastCommand = name;
        lastSentAt = now;
        status.textContent = command[0] + ' · ' + Math.round(gesture.score * 100) + '%';
        command[1]();
      }
    }
  }
  if (stream) frame = requestAnimationFrame(classify);
}

async function startCamera() {
  const attempt = ++request;
  enable.disabled = true;
  disable.disabled = false;
  status.textContent = 'Loading gesture recognition…';
  try {
    recognizer = await loadRecognizer();
    if (attempt !== request) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      stopCamera('Camera access requires a secure connection and a supported browser.');
      return;
    }
    status.textContent = 'Waiting for camera permission…';
    const capture = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    if (attempt !== request) {
      capture.getTracks().forEach(track => track.stop());
      return;
    }
    stream = capture;
    video.srcObject = stream;
    await video.play();
    if (attempt !== request) return;
    video.hidden = false;
    get('camera-placeholder').hidden = true;
    pending = lastCommand = null;
    neutralSince = null;
    lastSentAt = -Infinity;
    lastVideoTime = -1;
    status.textContent = 'Camera on. Hold one gesture.';
    frame = requestAnimationFrame(classify);
  } catch (error) {
    if (attempt !== request) return;
    stopCamera(error.name === 'NotAllowedError'
      ? 'Camera permission was denied. The slide buttons still work.'
      : 'The camera or recognition model could not load. The slide buttons still work.');
  }
}

previous.addEventListener('click', () => showSlide(index - 1));
next.addEventListener('click', () => showSlide(index + 1));
enable.addEventListener('click', startCamera);
disable.addEventListener('click', () => stopCamera());
window.addEventListener('pagehide', () => stopCamera());
showSlide(0);
