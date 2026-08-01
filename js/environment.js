import { scene } from './scene.js';
import { rand } from './config.js';
import { getTerrainHeight } from './terrain.js';

const cloudsGroup = new THREE.Group();
const cloudSpeed = [];
const birds = [];

const leafParticleCount = 250;
const leafData = [];
let leafInstancedMesh = null;
const dummy = new THREE.Object3D();

export function initEnvironment() {
  // Clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xed9e74, roughness: 1.0, flatShading: true, transparent: true, opacity: 0.85 });
  for (let c = 0; c < 70; c++) {
    const cloud = new THREE.Group();
    const puffCount = Math.floor(rand(5, 12));
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(10, 22), 1), cloudMat);
      puff.position.set(p * rand(8, 14), rand(-3, 4), rand(-6, 6));
      puff.scale.set(1, rand(0.5, 0.8), 1);
      cloud.add(puff);
    }
    cloud.position.set(rand(-600, 600), rand(110, 160), rand(-600, 600));
    cloudsGroup.add(cloud);
    cloudSpeed.push(rand(2.0, 6.0));
  }
  scene.add(cloudsGroup);

  // Birds
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x1a0d00, roughness: 0.6, side: THREE.DoubleSide });
  for (let b = 0; b < 50; b++) {
    const birdGroup = new THREE.Group();
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 0, 0, 2.2, 0.3, -0.8, 0, 0, 1.0,
      0, 0, 0, -2.2, 0.3, -0.8, 0, 0, 1.0
    ]), 3));
    wingGeo.computeVertexNormals();
    birdGroup.add(new THREE.Mesh(wingGeo, birdMat));

    const radius = rand(20, 120);
    const angle = rand(0, Math.PI * 2);
    const altitude = rand(25, 55);
    birdGroup.position.set(Math.cos(angle) * radius, altitude, Math.sin(angle) * radius);
    scene.add(birdGroup);

    birds.push({ mesh: birdGroup, radius, angle, altitude, speed: rand(0.4, 0.9), flapSpeed: rand(8, 14) });
  }

  // Falling Leaves
  leafInstancedMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.25, 0.4),
    new THREE.MeshStandardMaterial({ color: 0xd97706, side: THREE.DoubleSide, roughness: 0.8 }),
    leafParticleCount
  );
  for (let i = 0; i < leafParticleCount; i++) {
    leafData.push({
      x: rand(-200, 200), y: rand(5, 30), z: rand(-200, 200),
      rotX: rand(0, Math.PI), rotY: rand(0, Math.PI), rotZ: rand(0, Math.PI),
      speedY: rand(1.2, 2.5), swaySpeed: rand(1.5, 3.5), swayOffset: rand(0, Math.PI * 2)
    });
  }
  scene.add(leafInstancedMesh);
}

export function updateEnvironment(delta, elapsedTime, playerMesh) {
  // Update Clouds
  cloudsGroup.children.forEach((cloud, idx) => {
    cloud.position.x += delta * cloudSpeed[idx];
    if (cloud.position.x > 600) cloud.position.x = -600;
  });

  // Update Birds
  birds.forEach(bird => {
    bird.angle += bird.speed * delta * 0.3;
    const centerX = playerMesh ? playerMesh.position.x : 0;
    const centerZ = playerMesh ? playerMesh.position.z : 0;

    bird.mesh.position.x = centerX + Math.cos(bird.angle) * bird.radius;
    bird.mesh.position.z = centerZ + Math.sin(bird.angle) * bird.radius;
    bird.mesh.position.y = (playerMesh ? playerMesh.position.y : 0) + bird.altitude;
    bird.mesh.rotation.y = -bird.angle + Math.PI / 2;
    bird.mesh.children[0].rotation.z = Math.sin(elapsedTime * bird.flapSpeed) * 0.4;
  });

  // Update Leaves
  if (leafInstancedMesh) {
    for (let i = 0; i < leafParticleCount; i++) {
      const leaf = leafData[i];
      leaf.y -= leaf.speedY * delta;
      leaf.x += Math.sin(elapsedTime * leaf.swaySpeed + leaf.swayOffset) * 0.4 * delta;
      leaf.rotX += delta * 2;
      leaf.rotY += delta * 1.5;

      const floorY = getTerrainHeight(leaf.x, leaf.z);
      if (leaf.y <= floorY) {
        leaf.y = floorY + rand(15, 30);
        if (playerMesh) {
          leaf.x = playerMesh.position.x + rand(-60, 60);
          leaf.z = playerMesh.position.z + rand(-60, 60);
        }
      }

      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(leaf.rotX, leaf.rotY, leaf.rotZ);
      dummy.updateMatrix();
      leafInstancedMesh.setMatrixAt(i, dummy.matrix);
    }
    leafInstancedMesh.instanceMatrix.needsUpdate = true;
  }
}