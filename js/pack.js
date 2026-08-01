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
    let packFox = (typeof THREE.SkeletonUtils !== 'undefined') 
      ? THREE.SkeletonUtils.clone(gltf.scene) 
      : gltf.scene.clone(true);

    makeTransparent(packFox);

    const isGiantFox = (p === 0);

    const offsetX = isGiantFox ? 0 : rand(-14, 14);
    const offsetZ = isGiantFox ? 0 : rand(-14, 14);
    const spawnX = startX + offsetX;
    const spawnZ = startZ + offsetZ;
    
    // Y Offset: Higher for the giant fox to keep its paws above ground
    const yOffset = isGiantFox ? (CONFIG.silverFoxYOffset || 0.45) : CONFIG.modelYOffset;
    const spawnY = getTerrainHeight(spawnX, spawnZ) + yOffset;

    packFox.position.set(spawnX, spawnY, spawnZ);
    
    // Scale: 1.10 for the giant fox vs 0.33 for standard pack foxes
    const foxScale = isGiantFox ? 1.10 : 0.33;
    packFox.scale.set(foxScale, foxScale, foxScale);
    scene.add(packFox);

    let packMixer = null, runAction = null, walkAction = null, idleAction = null;
    if (gltf.animations && gltf.animations.length > 0) {
      packMixer = new THREE.AnimationMixer(packFox);
      
      const runClip = gltf.animations.find(c => c.name.toLowerCase().includes('hit') || c.name.toLowerCase().includes('run')) || gltf.animations[0];
      const walkClip = gltf.animations.find(c => c.name.toLowerCase().includes('walk')) || gltf.animations[0];
      const idleClip = gltf.animations.find(c => {
        const n = c.name.toLowerCase();
        return n.includes('idle') || n.includes('survey') || n.includes('stand') || n.includes('rest');
      }) || gltf.animations[0];

      runAction = packMixer.clipAction(runClip);
      walkAction = packMixer.clipAction(walkClip);
      idleAction = packMixer.clipAction(idleClip);

      runAction.reset().setEffectiveTimeScale(rand(3.0, 4.0)).setEffectiveWeight(1.0).play();
    }

    packFoxes.push({
      id: p, 
      isGiant: isGiantFox,
      yOffset: yOffset,
      mesh: packFox, 
      mixer: packMixer,
      runAction, walkAction, idleAction, activeClip: 'run',
      offsetX, offsetZ, facingYaw: 0,
      progressOffset: isGiantFox ? 0 : rand(-0.06, 0.02),
      speedFactor: isGiantFox ? 1.0 : rand(0.85, 1.15),
      hasReachedEnd: false, 
      wanderState: 'idle', 
      stateTimer: rand(1.0, 4.0),
      wanderAngle: rand(-Math.PI, Math.PI), 
      wanderSpeed: rand(1.5, 3.0),
      originX: 0, originZ: 0
    });
  }
}

function transitionPackAnimation(pf, newClip, timeScale = 1.0) {
  if (pf.activeClip === newClip) return;
  const clips = { 'run': pf.runAction, 'walk': pf.walkAction, 'idle': pf.idleAction };
  
  const targetAction = clips[newClip] || pf.idleAction || pf.runAction;

  if (pf.mixer && targetAction) {
    pf.mixer.stopAllAction();
    targetAction.reset();
    targetAction.setEffectiveTimeScale(timeScale);
    targetAction.setEffectiveWeight(1.0);
    targetAction.play();
  }
  
  pf.activeClip = newClip;
}

export function updatePack(delta) {
  if (!trajectoryCurve) return;

  packBaseProgress += (CONFIG.packSpeed / trajectoryCurve.getLength()) * delta;

  packFoxes.forEach((pf) => {
    if (pf.mixer) pf.mixer.update(delta);

    let foxProgress = Math.max(0, (packBaseProgress + pf.progressOffset) * pf.speedFactor);

    if (foxProgress >= 1.0) {
      foxProgress = 1.0;
      if (!pf.hasReachedEnd) {
        pf.hasReachedEnd = true;

        if (pf.isGiant) {
          let sumX = 0, sumZ = 0, totalCount = 0;
          packFoxes.forEach(other => {
            if (!other.isGiant) {
              sumX += other.mesh.position.x;
              sumZ += other.mesh.position.z;
              totalCount++;
            }
          });

          pf.originX = totalCount > 0 ? (sumX / totalCount) : pf.mesh.position.x;
          pf.originZ = totalCount > 0 ? (sumZ / totalCount) : pf.mesh.position.z;
          
          pf.wanderState = 'idle';
          pf.mesh.position.set(pf.originX, getTerrainHeight(pf.originX, pf.originZ) + pf.yOffset, pf.originZ);
          
          transitionPackAnimation(pf, 'idle', 1.0);
        } else {
          pf.originX = pf.mesh.position.x;
          pf.originZ = pf.mesh.position.z;
          pf.wanderState = Math.random() < 0.5 ? 'idle' : 'walking';
          pf.stateTimer = rand(2.0, 6.0);
          transitionPackAnimation(pf, pf.wanderState === 'idle' ? 'idle' : 'walk', 1.0);
        }
      }
    }

    if (!pf.hasReachedEnd) {
      if (pf.activeClip !== 'run') {
        transitionPackAnimation(pf, 'run', rand(3.0, 4.0));
      }

      const indPos = trajectoryCurve.getPointAt(foxProgress);
      const indTangent = trajectoryCurve.getTangentAt(foxProgress);
      const indHeadingYaw = Math.atan2(indTangent.x, indTangent.z);

      pf.mesh.position.x += (indPos.x + pf.offsetX - pf.mesh.position.x) * 5.0 * delta;
      pf.mesh.position.z += (indPos.z + pf.offsetZ - pf.mesh.position.z) * 5.0 * delta;

      checkEnvCollisions(pf.mesh);
      pf.mesh.position.y = getTerrainHeight(pf.mesh.position.x, pf.mesh.position.z) + pf.yOffset;

      let diff = indHeadingYaw - pf.facingYaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      pf.facingYaw += diff * 8.0 * delta;

      applySlopeQuaternion(pf.mesh, pf.facingYaw, delta, 10.0);
    } else {
      if (pf.isGiant) {
        pf.mesh.position.y = getTerrainHeight(pf.originX, pf.originZ) + pf.yOffset;
        applySlopeQuaternion(pf.mesh, pf.facingYaw, delta, 8.0);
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

        pf.mesh.position.y = getTerrainHeight(pf.mesh.position.x, pf.mesh.position.z) + pf.yOffset;
        applySlopeQuaternion(pf.mesh, pf.facingYaw, delta, 8.0);
      }
    }
  });

  // Pack solid fox-to-fox collisions
  for (let i = 0; i < packFoxes.length; i++) {
    for (let j = i + 1; j < packFoxes.length; j++) {
      const f1 = packFoxes[i], f2 = packFoxes[j];
      const dx = f2.mesh.position.x - f1.mesh.position.x;
      const dz = f2.mesh.position.z - f1.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      
      const r1 = f1.isGiant ? CONFIG.foxCollisionRadius * 3.0 : CONFIG.foxCollisionRadius;
      const r2 = f2.isGiant ? CONFIG.foxCollisionRadius * 3.0 : CONFIG.foxCollisionRadius;
      const minDistance = r1 + r2;

      if (dist < minDistance && dist > 0.0001) {
        const overlap = (minDistance - dist);
        if (f1.isGiant) {
          f2.mesh.position.x += (dx / dist) * overlap;
          f2.mesh.position.z += (dz / dist) * overlap;
        } else if (f2.isGiant) {
          f1.mesh.position.x -= (dx / dist) * overlap;
          f1.mesh.position.z -= (dz / dist) * overlap;
        } else {
          f1.mesh.position.x -= (dx / dist) * (overlap * 0.5);
          f1.mesh.position.z -= (dz / dist) * (overlap * 0.5);
          f2.mesh.position.x += (dx / dist) * (overlap * 0.5);
          f2.mesh.position.z += (dz / dist) * (overlap * 0.5);
        }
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