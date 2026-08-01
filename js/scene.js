export const scene = new THREE.Scene();

const sunsetSkyColor = 0xcc5522;
const sunsetFogColor = 0xd96836;
scene.background = new THREE.Color(sunsetSkyColor);
scene.fog = new THREE.FogExp2(sunsetFogColor, 0.0035);

export const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2500);

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
document.body.appendChild(renderer.domElement);

// Lighting
const ambientLight = new THREE.AmbientLight(0xff7744, 0.45);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xff6633, 0x3d2817, 0.45);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight(0xffaa44, 1.8);
sun.position.set(-400, 120, -300);
sun.castShadow = true;
sun.shadow.bias = -0.0005;
sun.shadow.mapSize.width = 4096;
sun.shadow.mapSize.height = 4096;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 1200;
const d = 500;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
scene.add(sun);