import { scene, camera } from './scene.js';
import { CONFIG, state } from './config.js';
import { getTerrainHeight, trees, rocks } from './terrain.js';
import { playFootstepSound } from './audio.js';
import { packFoxes, packBaseProgress, trajectoryCurve, spawnPack } from './pack.js';

export let foxMesh = null;
let mixer = null;
const actions = {};
let activeAction = null;

let currentFacingYaw = 0;
let velocity = new THREE.Vector3();
let canJump = false;
let jumpCooldownTimer = 0;
const JUMP_COOLDOWN_DELAY = 1.7;
let footstepTimer = 0;

function fadeToAction(name, duration = 0.15, timeScale = 1.0) {
  const previousAction = activeAction;
  activeAction = actions[name];
  if (!activeAction) return;

  if (previousAction !== activeAction) {
    if (previousAction) previousAction.fadeOut(duration);
    activeAction.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).fadeIn(duration).play();
  } else {
    activeAction.setEffectiveTimeScale(timeScale);
  }
}

export function loadPlayerModel() {
  const loader = new THREE.GLTFLoader();
  loader.load('foxlisa.glb', (gltf) => {
    foxMesh = gltf.scene;
    foxMesh.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });

    foxMesh.scale.set(0.35, 0.35, 0.35);
    foxMesh.position.set(0, getTerrainHeight(0, 0) + CONFIG.modelYOffset, 0);
    scene.add(foxMesh);

    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(foxMesh);
      gltf.animations.forEach((clip) => { actions[clip.name.toLowerCase()] = mixer.clipAction(clip); });

      const findClip = (name) => gltf.animations.find(c => c.name.toLowerCase().includes(name));
      if (!actions['idle']) actions['idle'] = mixer.clipAction(findClip('idle') || gltf.animations[0]);
      if (!actions['walk']) actions['walk'] = mixer.clipAction(findClip('walk') || gltf.animations[0]);
      if (!actions['hit']) actions['hit'] = mixer.clipAction(findClip('hit') || gltf.animations[0]);

      fadeToAction('idle', 0);
    }

    spawnPack(gltf);
    document.getElementById('loading').textContent = 'Model Loaded!';
  }, 
  (xhr) => {
    const percent = Math.round((xhr.loaded / (xhr.total || 1)) * 100);
    document.getElementById('loading').textContent = `Loading model: ${percent}%`;
  },
  (err) => {
    console.error(err);
    document.getElementById('loading').textContent = 'Error loading model';
  });
}

export function initControls() {
  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyW') state.moveForward = true;
    if (e.code === 'KeyS') state.moveBackward = true;
    if (e.code === 'KeyA') state.moveLeft = true;
    if (e.code === 'KeyD') state.moveRight = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.isRunning = true;
    if (e.code === 'KeyF') state.autoFollowPack = !state.autoFollowPack;

    if (e.code === 'Space' && canJump && jumpCooldownTimer <= 0) {
      velocity.y += 20;
      canJump = false;
      jumpCooldownTimer = JUMP_COOLDOWN_DELAY;
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW') state.moveForward = false;
    if (e.code === 'KeyS') state.moveBackward = false;
    if (e.code === 'KeyA') state.moveLeft = false;
    if (e.code === 'KeyD') state.moveRight = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.isRunning = false;
  });

  document.addEventListener('mousemove', (e) => {
    if (!state.isLocked) return;
    state.cameraYaw -= e.movementX * 0.003;
    state.cameraPitch = Math.max(0.05, Math.min(Math.PI / 2.5, state.cameraPitch + e.movementY * 0.003));
  });
}

export function updatePlayer(delta) {
  if (mixer) mixer.update(delta);
  if (!state.isLocked || !foxMesh) return;

  if (jumpCooldownTimer > 0) jumpCooldownTimer -= delta;

  velocity.x -= velocity.x * 10.0 * delta;
  velocity.z -= velocity.z * 10.0 * delta;
  velocity.y -= 30.0 * delta;

  const moveSpeed = state.isRunning ? 120.0 : 50.0;
  const moveDir = new THREE.Vector3();

  if (state.autoFollowPack && packBaseProgress < 1.0 && trajectoryCurve) {
    const packCenterPos = trajectoryCurve.getPointAt(Math.min(1.0, packBaseProgress));
    const dx = packCenterPos.x - foxMesh.position.x;
    const dz = packCenterPos.z - foxMesh.position.z;

    if (Math.hypot(dx, dz) > 2.0) {
      const followAngle = Math.atan2(dx, dz);
      velocity.x += Math.sin(followAngle) * moveSpeed * delta;
      velocity.z += Math.cos(followAngle) * moveSpeed * delta;

      let diff = followAngle - currentFacingYaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      currentFacingYaw += diff * 12.0 * delta;
    }
  } else {
    if (state.moveForward) moveDir.z += 1;
    if (state.moveBackward) moveDir.z -= 1;
    if (state.moveLeft) moveDir.x += 1;
    if (state.moveRight) moveDir.x -= 1;

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      const moveAngle = Math.atan2(moveDir.x, moveDir.z) + state.cameraYaw;

      velocity.x += Math.sin(moveAngle) * moveSpeed * delta;
      velocity.z += Math.cos(moveAngle) * moveSpeed * delta;

      let diff = moveAngle - currentFacingYaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      currentFacingYaw += diff * 12.0 * delta;
    }
  }

  const isMoving = (state.autoFollowPack && packBaseProgress < 1.0) || moveDir.lengthSq() > 0;

  if (isMoving) {
    fadeToAction(state.isRunning ? 'hit' : 'walk', 0.1, state.isRunning ? 5 : 3.0);
    if (canJump) {
      footstepTimer += delta;
      if (footstepTimer >= (state.isRunning ? 0.22 : 0.38)) {
        playFootstepSound(state.isRunning);
        footstepTimer = 0;
      }
    }
  } else {
    fadeToAction('idle', 0.15, 1.0);
    footstepTimer = 0;
  }

  foxMesh.position.x += velocity.x * delta;
  foxMesh.position.z += velocity.z * delta;
  foxMesh.position.y += velocity.y * delta;

  // Ground Elevation Collision
  const currentTerrainY = getTerrainHeight(foxMesh.position.x, foxMesh.position.z) + CONFIG.modelYOffset;
  if (foxMesh.position.y < currentTerrainY) {
    velocity.y = 0;
    foxMesh.position.y = currentTerrainY;
    canJump = true;
  }

  // Player collisions with pack foxes
  packFoxes.forEach((pf) => {
    const dx = foxMesh.position.x - pf.mesh.position.x;
    const dz = foxMesh.position.z - pf.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    const minPlayerDist = CONFIG.foxCollisionRadius * 2.0;

    if (dist < minPlayerDist && dist > 0.0001) {
      const pushAngle = Math.atan2(dz, dx);
      foxMesh.position.x = pf.mesh.position.x + Math.cos(pushAngle) * minPlayerDist;
      foxMesh.position.z = pf.mesh.position.z + Math.sin(pushAngle) * minPlayerDist;
    }
  });

  // Pitch Angle Terrain Alignment
  const deltaDist = 0.4;
  const forwardX = Math.sin(currentFacingYaw), forwardZ = Math.cos(currentFacingYaw);
  const frontY = getTerrainHeight(foxMesh.position.x + forwardX * deltaDist, foxMesh.position.z + forwardZ * deltaDist);
  const backY = getTerrainHeight(foxMesh.position.x - forwardX * deltaDist, foxMesh.position.z - forwardZ * deltaDist);

  let pitchAngle = THREE.MathUtils.clamp(Math.atan2(frontY - backY, deltaDist * 2), -Math.PI / 4, Math.PI / 4);
  const targetQuaternion = new THREE.Quaternion();
  targetQuaternion.multiplyQuaternions(
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), currentFacingYaw),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-1, 0, 0), pitchAngle)
  );
  foxMesh.quaternion.slerp(targetQuaternion, 10.0 * delta);

  // Environment Collisions
  trees.concat(rocks).forEach(obj => {
    const dx = foxMesh.position.x - obj.x;
    const dz = foxMesh.position.z - obj.z;
    const dist = Math.hypot(dx, dz);
    const minDist = obj.radius + 0.3;
    if (dist < minDist) {
      const angle = Math.atan2(dz, dx);
      foxMesh.position.x = obj.x + Math.cos(angle) * minDist;
      foxMesh.position.z = obj.z + Math.sin(angle) * minDist;
    }
  });

  // Camera Third-Person Orbit Logic
  const cameraDistance = 6.0;
  const targetY = foxMesh.position.y + 0.6;
  camera.position.set(
    foxMesh.position.x - Math.sin(state.cameraYaw) * Math.cos(state.cameraPitch) * cameraDistance,
    targetY + Math.sin(state.cameraPitch) * cameraDistance,
    foxMesh.position.z - Math.cos(state.cameraYaw) * Math.cos(state.cameraPitch) * cameraDistance
  );
  camera.lookAt(foxMesh.position.x, targetY, foxMesh.position.z);
}