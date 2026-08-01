import { scene } from './scene.js';
import { CONFIG, rand } from './config.js';
import { getTerrainHeight, trees, rocks } from './terrain.js';

export const packFoxes = [];
export let packBaseProgress = 0;
export let trajectoryCurve = null;
export let startX = 0, startZ = 20;

export function initPackPath() {
  const pathWaypoints = [];
  const borderTargetAngle = rand(-Math.PI, Math.PI);
  const borderRadius = 460;
  const targetX = Math.cos(borderTargetAngle) * borderRadius;
  const targetZ = Math.sin(borderTargetAngle) * borderRadius;

  const segmentCount = 20;
  const midCurveOffset = rand(-120, 120);
  const midX = (startX + targetX) * 0.5 + Math.cos(borderTargetAngle + Math.PI / 2) * midCurveOffset;
  const midZ = (startZ + targetZ) * 0.5 + Math.sin(borderTargetAngle + Math.PI / 2) * midCurveOffset;

  for (let i = 0; i <= segmentCount; i++) {
    const t = i / segmentCount;
    const x = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * midX + t * t * targetX;
    const z = (1 - t) * (1 - t) * startZ + 2 * (1 - t) * t * midZ + t * t * targetZ;
    const y = getTerrainHeight(x, z) + 0.3;
    pathWaypoints.push(new THREE.Vector3(x, y, z));
  }
  trajectoryCurve = new THREE.CatmullRomCurve3(pathWaypoints);
}

function makeTransparent(mesh) {
  mesh.traverse((child) => {
    if (child.isMesh) {
      child.material = child.material.clone();
      child.material.transparent = true;
      child.material.opacity = 1.0;
    }
  });
}

export function spawnPack(gltf) {
  for (let p = 0; p < CONFIG.packCount; p++) {
    let packFox = (typeof THREE.SkeletonUtils !== 'undefined') ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    makeTransparent(packFox);

    const offsetX = rand(-14, 14);
    const offsetZ = rand(-14, 14);
    const spawnX = startX + offsetX;
    const spawnZ = startZ + offsetZ;
    const spawnY = getTerrainHeight(spawnX, spawnZ) + CONFIG.modelYOffset;

    packFox.position.set(spawnX, spawnY, spawnZ);
    packFox.scale.set(0.33, 0.33, 0.33);
    scene.add(packFox);

    let packMixer = null, runAction = null, walkAction = null, idleAction = null;
    if (gltf.animations && gltf.animations.length > 0) {
      packMixer = new THREE.AnimationMixer(packFox);
      runAction = packMixer.clipAction(gltf.animations.find(c => c.name.toLowerCase().includes('hit')) || gltf.animations[0]);
      walkAction = packMixer.clipAction(gltf.animations.find(c => c.name.toLowerCase().includes('walk')) || gltf.animations[0]);
      idleAction = packMixer.clipAction(gltf.animations.find(c => c.name.toLowerCase().includes('idle')) || gltf.animations[0]);

      runAction.setEffectiveTimeScale(rand(3.0, 4.0)).play();
    }

    packFoxes.push({
      id: p, mesh: packFox, mixer: packMixer,
      runAction, walkAction, idleAction, activeClip: 'run',
      offsetX, offsetZ, facingYaw: 0,
      progressOffset: rand(-0.06, 0.02), speedFactor: rand(0.85, 1.15),
      hasReachedEnd: false, wanderState: 'idle', stateTimer: rand(1.0, 4.0),
      wanderAngle: rand(-Math.PI, Math.PI), wanderSpeed: rand(1.5, 3.0),
      originX: 0, originZ: 0
    });
  }
}

function transitionPackAnimation(pf, newClip, timeScale = 1.0, duration = 0.3) {
  if (pf.activeClip === newClip) return;
  const clips = { 'run': pf.runAction, 'walk': pf.walkAction, 'idle': pf.idleAction };
  if (clips[pf.activeClip]) clips[pf.activeClip].fadeOut(duration);
  if (clips[newClip]) clips[newClip].reset().setEffectiveTimeScale(timeScale).fadeIn(duration).play();
  pf.activeClip = newClip;
}

export function updatePack(delta) {
  if (!trajectoryCurve) return;

  packBaseProgress += (CONFIG.packSpeed / trajectoryCurve.getLength()) * delta;
  const clampedBaseProgress = Math.min(1.0, packBaseProgress);

  packFoxes.forEach((pf) => {
    if (pf.mixer) pf.mixer.update(delta);

    let foxProgress = Math.max(0, (packBaseProgress + pf.progressOffset) * pf.speedFactor);

    if (foxProgress >= 1.0) {
      foxProgress = 1.0;
      if (!pf.hasReachedEnd) {
        pf.hasReachedEnd = true;
        pf.originX = pf.mesh.position.x;
        pf.originZ = pf.mesh.position.z;
        pf.wanderState = Math.random() < 0.5 ? 'idle' : 'walking';
        pf.stateTimer = rand(2.0, 6.0);
        transitionPackAnimation(pf, pf.wanderState === 'idle' ? 'idle' : 'walk', 1.0);
      }
    }

    if (!pf.hasReachedEnd) {
      const indPos = trajectoryCurve.getPointAt(foxProgress);
      const indTangent = trajectoryCurve.getTangentAt(foxProgress);
      const indHeadingYaw = Math.atan2(indTangent.x, indTangent.z);

      pf.mesh.position.x += (indPos.x + pf.offsetX - pf.mesh.position.x) * 5.0 * delta;
      pf.mesh.position.z += (indPos.z + pf.offsetZ - pf.mesh.position.z) * 5.0 * delta;

      checkEnvCollisions(pf.mesh);
      pf.mesh.position.y = getTerrainHeight(pf.mesh.position.x, pf.mesh.position.z) + CONFIG.modelYOffset;

      let diff = indHeadingYaw - pf.facingYaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      pf.facingYaw += diff * 8.0 * delta;

      applySlopeQuaternion(pf.mesh, pf.facingYaw, delta, 10.0);
    } else {
      pf.stateTimer -= delta;
      if (pf.stateTimer <= 0) pf.stateTimer = rand(2.5, 6.0);

      if (pf.wanderState === 'walking') {
        pf.wanderSpeed = 0.5;
        pf.mesh.position.x += Math.sin(pf.wanderAngle) * pf.wanderSpeed * delta;
        pf.mesh.position.z += Math.cos(pf.wanderAngle) * pf.wanderSpeed * delta;

        if (Math.hypot(pf.mesh.position.x - pf.originX, pf.mesh.position.z - pf.originZ) > 25.0) {
          pf.wanderAngle = Math.atan2(pf.originX - pf.mesh.position.x, pf.originZ - pf.mesh.position.z);
        }

        checkEnvCollisions(pf.mesh, () => { pf.wanderAngle = rand(-Math.PI, Math.PI); });

        let diff = pf.wanderAngle - pf.facingYaw;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        pf.facingYaw += diff * 5.0 * delta;
      }

      pf.mesh.position.y = getTerrainHeight(pf.mesh.position.x, pf.mesh.position.z) + CONFIG.modelYOffset;
      applySlopeQuaternion(pf.mesh, pf.facingYaw, delta, 8.0);
    }
  });

  // Pack solid fox-to-fox collisions
  for (let i = 0; i < packFoxes.length; i++) {
    for (let j = i + 1; j < packFoxes.length; j++) {
      const f1 = packFoxes[i], f2 = packFoxes[j];
      const dx = f2.mesh.position.x - f1.mesh.position.x;
      const dz = f2.mesh.position.z - f1.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      const minDistance = CONFIG.foxCollisionRadius * 2.0;

      if (dist < minDistance && dist > 0.0001) {
        const overlap = (minDistance - dist) * 0.5;
        f1.mesh.position.x -= (dx / dist) * overlap;
        f1.mesh.position.z -= (dz / dist) * overlap;
        f2.mesh.position.x += (dx / dist) * overlap;
        f2.mesh.position.z += (dz / dist) * overlap;
      }
    }
  }
}

function checkEnvCollisions(mesh, onCollide = null) {
  trees.concat(rocks).forEach(obj => {
    const dx = mesh.position.x - obj.x;
    const dz = mesh.position.z - obj.z;
    const dist = Math.hypot(dx, dz);
    const minDist = obj.radius + 0.35;
    if (dist < minDist) {
      const angle = Math.atan2(dz, dx);
      mesh.position.x = obj.x + Math.cos(angle) * minDist;
      mesh.position.z = obj.z + Math.sin(angle) * minDist;
      if (onCollide) onCollide();
    }
  });
}

function applySlopeQuaternion(mesh, yaw, delta, slerpSpeed) {
  const deltaDist = 0.4;
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const frontY = getTerrainHeight(mesh.position.x + forwardX * deltaDist, mesh.position.z + forwardZ * deltaDist);
  const backY = getTerrainHeight(mesh.position.x - forwardX * deltaDist, mesh.position.z - forwardZ * deltaDist);

  let pitchAngle = THREE.MathUtils.clamp(Math.atan2(frontY - backY, deltaDist * 2), -Math.PI / 4, Math.PI / 4);

  const targetQuat = new THREE.Quaternion();
  const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const pitchQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-1, 0, 0), pitchAngle);

  targetQuat.multiplyQuaternions(yawQuat, pitchQuat);
  mesh.quaternion.slerp(targetQuat, slerpSpeed * delta);
}