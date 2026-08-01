import { camera } from './scene.js';

export const listener = new THREE.AudioListener();
camera.add(listener);

export const bgStream = new Audio('https://stream.zeno.fm/f3wvbbqmdg8uv');
bgStream.crossOrigin = "anonymous";
bgStream.loop = true;
bgStream.volume = 0.15;

export function playFootstepSound(isFast) {
  const audioCtx = listener.context;
  if (audioCtx.state === 'suspended') return;

  const bufferSize = audioCtx.sampleRate * (isFast ? 0.08 : 0.10);
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
  }

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(isFast ? 100 : 150, audioCtx.currentTime);

  const gain = audioCtx.createGain();
  const stepVolume = isFast ? 0.5 : 0.20;
  gain.gain.setValueAtTime(stepVolume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (isFast ? 0.08 : 0.10));

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);

  noise.start();
}