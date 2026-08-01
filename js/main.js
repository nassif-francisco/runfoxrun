import { scene, camera, renderer } from './scene.js';
import { state } from './config.js';
import { listener, bgStream } from './audio.js';
import { initTerrain } from './terrain.js';
import { initEnvironment, updateEnvironment } from './environment.js';
import { initPackPath, updatePack } from './pack.js';
import { loadPlayerModel, initControls, updatePlayer, foxMesh } from './player.js';

const clock = new THREE.Clock();
const instructions = document.getElementById('instructions');

// Initialize World
initTerrain();
initEnvironment();
initPackPath();
loadPlayerModel();
initControls();

// Pointer Lock & Audio Resume Handlers
instructions.addEventListener('click', () => {
  document.body.requestPointerLock();
  if (listener.context.state === 'suspended') {
    listener.context.resume();
  }
  if (bgStream.paused) {
    bgStream.play().catch(e => console.error("Audio stream playback error:", e));
  }
});

document.addEventListener('pointerlockchange', () => {
  state.isLocked = (document.pointerLockElement === document.body);
  instructions.style.display = state.isLocked ? 'none' : 'flex';
  if (!state.isLocked && !bgStream.paused) {
    bgStream.pause();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Game Render Loop
function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  const elapsedTime = clock.getElapsedTime();

  updateEnvironment(delta, elapsedTime, foxMesh);
  updatePack(delta);
  updatePlayer(delta);

  renderer.render(scene, camera);
}



animate();