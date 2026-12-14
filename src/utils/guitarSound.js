// 지판을 누르면 그 칸의 실제 음높이로 기타 줄 뜯는 소리를 낸다.
// 녹음 파일 없이 Karplus-Strong 방식(잡음 → 짧은 지연선 반복 + 평균 필터)으로 바로 만든다.

// A4 = 440Hz 기준. E2는 A4보다 29반음 낮다.
const E2 = 440 * 2 ** (-29 / 12);
// 개방현 음높이(E2 기준 반음). 인덱스 = 줄 번호
const OPEN_SEMITONES = [null, 24, 19, 15, 10, 5, 0];

// E2(6번줄 개방현)=0 기준 반음 수
export function fretSemitone(string, fret) {
  return OPEN_SEMITONES[string] + fret;
}

export function fretFrequency(string, fret) {
  return E2 * 2 ** ((OPEN_SEMITONES[string] + fret) / 12);
}

let audio = null;
const buffers = new Map();
const ringing = new Map(); // 줄마다 울리는 소리. 같은 줄을 다시 누르면 이전 음을 멈춘다.

function getContext() {
  if (!audio) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audio = new AudioContextClass();
  }
  if (audio.state === 'suspended') audio.resume?.().catch(() => {});
  return audio;
}

// 지연선 길이가 정수라 생기는 음높이 오차는 재생 속도로 맞춘다.
function pluckBuffer(context, frequency) {
  const rate = context.sampleRate;
  const period = Math.max(2, Math.floor(rate / frequency));
  const cacheKey = `${rate}:${period}`;
  if (buffers.has(cacheKey)) return { buffer: buffers.get(cacheKey), period };

  const length = Math.floor(rate * 2.2);
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const line = new Float32Array(period);
  // 살짝 걸러낸 잡음으로 시작하면 피크 소리가 덜 날카롭다.
  let previous = 0;
  for (let index = 0; index < period; index += 1) {
    previous = previous * 0.5 + (Math.random() * 2 - 1) * 0.5;
    line[index] = previous;
  }
  // 한 주기마다 곱하는 감쇠. 낮은 음일수록 오래(약 2.5초) 울리고 높은 음은 짧게 울린다.
  const cycleFrequency = rate / (period - 0.5);
  const ringSeconds = cycleFrequency < 200 ? 2.5 : cycleFrequency < 500 ? 1.8 : 1.2;
  const decay = 10 ** (-3 / (cycleFrequency * ringSeconds));
  let position = 0;
  for (let index = 0; index < length; index += 1) {
    const current = line[position];
    const next = line[(position + 1) % period];
    data[index] = current;
    line[position] = decay * 0.5 * (current + next);
    position = (position + 1) % period;
  }
  buffers.set(cacheKey, buffer);
  return { buffer, period };
}

// 실제 녹음된 클래식(나일론) 기타 소리(smplr의 General MIDI 사운드폰트). 처음 누를 때 받아 오고, 받는 동안은 합성 소리로 낸다.
// 연습할 때 앞 음이 뒤 음을 덮지 않게 짧게(NOTE_SECONDS 뒤 RELEASE_SECONDS 동안 사라짐) 울린다.
const NOTE_SECONDS = 0.7;
const RELEASE_SECONDS = 0.25;
let nylon = null; // { player, ready }
const sampled = new Map(); // 줄마다 울리는 샘플 소리의 stop 함수

export function loadGuitar() {
  const context = getContext();
  if (!context || nylon) return;
  const entry = { player: null, ready: false };
  nylon = entry;
  import('smplr').then(({ Soundfont }) => {
    entry.player = Soundfont(context, { instrument: 'acoustic_guitar_nylon' });
    return entry.player.ready;
  }).then(() => { entry.ready = true; }).catch(() => { nylon = null; });
}

function playSample(string, fret, volume) {
  if (!nylon?.ready) return false;
  sampled.get(string)?.();
  // MIDI 40 = E2(6번줄 개방현)
  const stop = nylon.player.start({ note: 40 + fretSemitone(string, fret), velocity: Math.round(70 + volume * 50), duration: NOTE_SECONDS, ampRelease: RELEASE_SECONDS });
  sampled.set(string, stop);
  return true;
}

export function playFret(string, fret, volume = 0.6) {
  const context = getContext();
  if (!context) return;
  if (playSample(string, fret, volume)) return;
  const frequency = fretFrequency(string, fret);
  const { buffer, period } = pluckBuffer(context, frequency);
  // 다음 샘플과 평균을 내므로 되먹임 지연이 반 샘플 짧아져 실제 주기는 period - 0.5
  const naturalFrequency = context.sampleRate / (period - 0.5);

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = frequency / naturalFrequency;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = Math.min(6000, frequency * 12);
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + NOTE_SECONDS + RELEASE_SECONDS);
  source.connect(tone).connect(gain).connect(context.destination);

  const before = ringing.get(string);
  if (before) {
    before.gain.gain.cancelScheduledValues(now);
    before.gain.gain.setTargetAtTime(0.0001, now, 0.015);
    before.source.stop(now + 0.08);
  }
  ringing.set(string, { source, gain });
  source.onended = () => { if (ringing.get(string)?.source === source) ringing.delete(string); };
  source.start(now);
  source.stop(now + NOTE_SECONDS + RELEASE_SECONDS + 0.05);
}

// 오답 버저. 음이 어긋난 낮은 소리 두 개를 겹쳐서 기타 소리와 헷갈리지 않게 한다.
export const WRONG_SOUND_MS = 280;
export function playWrong(volume = 0.32) {
  const context = getContext();
  if (!context) return;
  const now = context.currentTime;
  const end = now + WRONG_SOUND_MS / 1000;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2000;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.setValueAtTime(volume, end - 0.1);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  tone.connect(gain).connect(context.destination);
  for (const frequency of [140, 148.5]) {
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    oscillator.connect(tone);
    oscillator.start(now);
    oscillator.stop(end + 0.02);
  }
}

// 정답 소리. 마이크 음높이 검출 범위(1400Hz 이하) 밖의 맑은 사인파라 기타 소리로 잘못 듣지 않는다.
// 'note': 한 음 맞음(짧은 띵), 'done': 코드·문제 하나 완성(두 음 올라가는 차임)
export function playRight(kind = 'note', volume = 0.22) {
  const context = getContext();
  if (!context) return;
  const now = context.currentTime;
  const notes = kind === 'done' ? [[1760, 0], [2349, 0.09]] : [[2093, 0]];
  for (const [frequency, delay] of notes) {
    const start = now + delay;
    const length = kind === 'done' ? 0.32 : 0.12;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }
}

// 메트로놈. 오디오 시계(초)로 미리 예약해야 박자가 흔들리지 않는다.
export function audioClock() {
  return getContext();
}
// 마이크 음높이 검출 범위(1400Hz 이하) 밖의 짧은 소리라 기타 음으로 잘못 듣지 않는다. accent: 마디 첫 박
export function scheduleClick(time, accent = false, volume = 0.5) {
  const context = getContext();
  if (!context) return;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(accent ? volume : volume * 0.6, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
  const oscillator = context.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = accent ? 2637 : 1760;
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(time);
  oscillator.stop(time + 0.05);
}
