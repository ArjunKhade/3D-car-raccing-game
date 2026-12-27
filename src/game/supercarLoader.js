import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { createGlowTexture, createLicensePlateTexture } from './textures';

let cachedTemplatePromise = null;
let sharedRedGlowTex = null;
let sharedFlameTex = null;

function getSharedGlows() {
  if (!sharedRedGlowTex) {
    sharedRedGlowTex = createGlowTexture(
      'rgba(255, 25, 35, 0.95)',
      'rgba(220, 0, 0, 0)'
    );
  }
  if (!sharedFlameTex) {
    sharedFlameTex = createGlowTexture(
      'rgba(125, 211, 252, 0.95)',
      'rgba(14, 165, 233, 0)'
    );
  }
  return { redGlowTex: sharedRedGlowTex, flameTex: sharedFlameTex };
}

/**
 * Loads the real Ferrari 458 Italia GLB supercar model (with local Draco decoders)
 * and its ambient occlusion contact shadow texture once, caching the result.
 */
export function loadFerrariTemplate() {
  if (cachedTemplatePromise) return cachedTemplatePromise;

  cachedTemplatePromise = new Promise((resolve, reject) => {
    const textureLoader = new THREE.TextureLoader();
    const aoTex = textureLoader.load('/models/ferrari_ao.png');

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/gltf/');

    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    loader.load(
      '/models/ferrari.glb',
      (gltf) => {
        const baseModel = gltf.scene.children[0];
        dracoLoader.dispose();
        resolve({ baseModel, aoTex });
      },
      undefined,
      (err) => {
        dracoLoader.dispose();
        cachedTemplatePromise = null;
        reject(err);
      }
    );
  });

  return cachedTemplatePromise;
}

/**
 * Clones the loaded Ferrari 458 Italia supercar with glossy metallic clearcoat
 * paint, smoked reflective glass, alloy rims, carbon trim, AO contact shadow,
 * and (for the player) reactive crimson brake-light flares & triple-exhaust boost flames.
 */
export function createFerrariInstance({
  baseModel,
  aoTex,
  bodyColor = 0xdc0018,
  isPlayer = false,
  rimColor = 0xe2e8f0,
}) {
  const { redGlowTex } = getSharedGlows();
  const wrapper = new THREE.Group();
  const carModel = baseModel.clone(true);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: isPlayer ? 0.61 : 0.55,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: .34,
    envMapIntensity: .72,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.92,
    roughness: 0.18,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0x161922,
    metalness: 0.45,
    roughness: 0.35,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09101c,
    metalness: 0.38,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: .52,
    envMapIntensity: .56,
  });

  // Enable cast shadows across the sculpted body & wheels
  carModel.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = ['body', 'glass', 'tire'].includes(node.name);
      node.receiveShadow = true;
    }
  });

  const body = carModel.getObjectByName('body');
  if (body) body.material = bodyMat;

  for (const name of ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr']) {
    const rim = carModel.getObjectByName(name);
    if (rim) rim.material = rimMat;
  }

  const trim = carModel.getObjectByName('trim');
  if (trim) trim.material = trimMat;

  const glass = carModel.getObjectByName('glass');
  if (glass) glass.material = glassMat;

  const wheelFL = carModel.getObjectByName('wheel_fl');
  const wheelFR = carModel.getObjectByName('wheel_fr');
  const wheelRL = carModel.getObjectByName('wheel_rl');
  const wheelRR = carModel.getObjectByName('wheel_rr');
  const wheels = [wheelFL, wheelFR, wheelRL, wheelRR].filter(Boolean);
  const frontPivots = [wheelFL, wheelFR].filter(Boolean);

  // Official Ferrari ambient occlusion multiply shadow grounded firmly on the road
  const aoShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.655 * 4, 1.3 * 4),
    new THREE.MeshBasicMaterial({
      map: aoTex,
      blending: THREE.MultiplyBlending,
      toneMapped: false,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    })
  );
  aoShadow.rotation.x = -Math.PI / 2;
  aoShadow.position.y = 0.02;
  aoShadow.renderOrder = 2;
  carModel.add(aoShadow);

  // Slightly widen scale (~1.04) so the supercar has heroic presence in our 3.5m highway lanes
  wrapper.scale.setScalar(1.04);
  wrapper.add(carModel);

  const brakeGlowSprites = [];
  const exhaustFlames = [];
  const tailBarMat = new THREE.MeshStandardMaterial({
    color: 0xdc0000,
    emissive: 0xcc0000,
    emissiveIntensity: 1.8,
  });

  if (isPlayer) {
    const lights = carModel.getObjectByName('lights_red');
    if (lights) lights.material = tailBarMat;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(.51, .135),
      new THREE.MeshBasicMaterial({ map: createLicensePlateTexture('APEX  01', '#101016', '#fff9c2', '#ffce16') })
    );
    plate.position.set(0, .626, 2.28);
    carModel.add(plate);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.061, .071, 28),
      new THREE.MeshBasicMaterial({ color: 0xff501a, toneMapped: false }));

    // Reactive glowing flares positioned cleanly over the Ferrari 458 twin rear taillights
    for (const side of [-1, 1]) {
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: redGlowTex,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.set(side * .76, .919, 2.181);
      const led = ring.clone();
      led.position.copy(glow.position);
      carModel.add(led);
      glow.scale.set(0.48, 0.34, 1);
      carModel.add(glow);
      brakeGlowSprites.push(glow);
    }

    // Subtle reactive cyan afterburner flames shooting rearward from the center triple exhaust
    const flameGeo = new THREE.ConeGeometry(0.042, 0.36, 10);
    flameGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.115, 0, 0.115]) {
      const flame = new THREE.Mesh(
        flameGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      flame.position.set(ex, 0.365, 2.3);
      flame.rotation.x = -0.06;
      carModel.add(flame);
      exhaustFlames.push(flame);
    }
  } else {
    // Subtle rear taillight glow on traffic supercars so they pop clearly down the highway
    for (const side of [-1, 1]) {
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: redGlowTex,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.set(side * 0.64, 0.83, 2.18);
      glow.scale.set(0.44, 0.28, 1);
      carModel.add(glow);
    }
  }

  return {
    mesh: wrapper,
    wheels,
    frontPivots,
    brakeGlowSprites,
    exhaustFlames,
    tailBarMat,
    wheelRadius: 0.35,
  };
}