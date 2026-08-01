import { scene } from './scene.js';
import { rand } from './config.js';

export function getTerrainHeight(x, z) {
  const mountains = (Math.sin(x * 0.005) * Math.cos(z * 0.005)) * 90.0;
  const ridges = Math.abs(Math.sin(x * 0.012 + z * 0.008)) * 35.0;
  const hills = Math.sin(x * 0.035) * 6.0 + Math.cos(z * 0.035) * 6.0;
  const micro = Math.sin(x * 0.15) * 0.7 + Math.cos(z * 0.15) * 0.7;
  return mountains + ridges + hills + micro;
}

export function getForestDensity(x, z) {
  return (Math.sin(x * 0.015) + Math.cos(z * 0.015) + Math.sin((x + z) * 0.008)) * 0.5;
}

export const trees = [];
export const rocks = [];

export function initTerrain() {
  const terrainSize = 1000;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 300, 300);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = [];

  const colorValley = new THREE.Color(0x382215);
  const colorSoil = new THREE.Color(0x523924);
  const colorGrass = new THREE.Color(0x315424);
  const colorHighGrass = new THREE.Color(0x233e19);
  const colorRockPeak = new THREE.Color(0x474643);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const vertexColor = new THREE.Color();
    if (y < -10) {
      vertexColor.copy(colorValley).lerp(colorSoil, (y + 40) / 30);
    } else if (y < 25) {
      vertexColor.copy(colorSoil).lerp(colorGrass, (y + 10) / 35);
    } else if (y < 65) {
      vertexColor.copy(colorGrass).lerp(colorHighGrass, (y - 25) / 40);
    } else {
      vertexColor.copy(colorHighGrass).lerp(colorRockPeak, THREE.MathUtils.clamp((y - 65) / 45, 0, 1));
    }
    colors.push(vertexColor.r, vertexColor.g, vertexColor.b);
  }

  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const ground = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05, flatShading: true })
  );
  ground.receiveShadow = true;
  scene.add(ground);

  // Spawning Trees
  const leafColors = [0x2e5a1c, 0x4f772d, 0xd97706, 0xa13d14, 0xc78a19];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2511, roughness: 0.9 });

  for (let i = 0; i < 1800; i++) {
    const x = rand(-450, 450);
    const z = rand(-450, 450);
    if (Math.hypot(x, z) < 12) continue;

    const terrainY = getTerrainHeight(x, z);
    const density = getForestDensity(x, z);

    if (density > -0.15 && terrainY < 70) {
      const treeGroup = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 4, 8), trunkMat);
      trunk.position.y = 2;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      const foliageMat = new THREE.MeshStandardMaterial({ color: leafColors[Math.floor(Math.random() * leafColors.length)], roughness: 0.7 });
      for (let j = 0; j < 3; j++) {
        const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.2 - j * 0.4, 3.2, 8), foliageMat);
        leaves.position.y = 3.5 + j * 1.5;
        leaves.castShadow = true;
        treeGroup.add(leaves);
      }
      treeGroup.position.set(x, terrainY, z);
      scene.add(treeGroup);
      trees.push({ x: x, z: z, radius: 0.6 });
    }
  }

  // Spawning Rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a5754, roughness: 0.8 });
  for (let i = 0; i < 300; i++) {
    const x = rand(-450, 450);
    const z = rand(-450, 450);
    if (Math.hypot(x, z) < 10) continue;

    const size = rand(1.0, 3.8);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 1), rockMat);
    const terrainY = getTerrainHeight(x, z);

    rock.position.set(x, terrainY + size / 2.5, z);
    rock.rotation.set(rand(0, Math.PI), rand(0, Math.PI), 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    rocks.push({ mesh: rock, radius: size, x: x, z: z });
  }
}