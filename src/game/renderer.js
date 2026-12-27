import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadFerrariTemplate, createFerrariInstance } from './supercarLoader';
import { createOutdoorEnvMap, createContactShadowTexture } from './textures';
import { buildEnvironment, roadAt } from './environment';
import { COLORS, LANE_WIDTH } from './race';

async function loadPlayer() {
  try {
    const template = await loadFerrariTemplate();
    return createFerrariInstance({ ...template, bodyColor: 0xe00009, isPlayer: true });
  } catch {
    const { createPlayerCar } = await import('./carFactory');
    return createPlayerCar(0xed1021);
  }
}

export async function createWorld(container) {
  const loader = new GLTFLoader();
  const [player, coast, rival, sky, rock] = await Promise.all([
    loadPlayer(), loader.loadAsync('/models/coast.glb'), loader.loadAsync('/models/rival.glb'),
    new THREE.TextureLoader().loadAsync('/coast.png'), new THREE.TextureLoader().loadAsync('/cliff.png'),
  ]);
  sky.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const env = createOutdoorEnvMap(renderer, sky);
  scene.environment = env.texture;
  const updateTrack = buildEnvironment(scene, sky, coast.scene, rock);
  const camera = new THREE.PerspectiveCamera(54, 1, .12, 330);
  const actor = player.mesh;
  scene.add(actor);
  container.appendChild(renderer.domElement);

  const finishes = {
    windows: new THREE.MeshStandardMaterial({ color: 0x071327, metalness: .7, roughness: .14 }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xc9c9c9, metalness: .8, roughness: .26 }),
    carbon: new THREE.MeshLambertMaterial({ color: 0x14131a }),
    tail: new THREE.MeshBasicMaterial({ color: 0xff1706, toneMapped: false }),
  };
  const colors = COLORS.map(color => new THREE.MeshStandardMaterial({ color, metalness: .36, roughness: .24 }));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6),
    new THREE.MeshBasicMaterial({ transparent: true, map: createContactShadowTexture(), depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .025;
  // A gold chevron separates the five race entrants from slower highway traffic.
  const arrow = new THREE.Shape();
  arrow.moveTo(-.38, .17);
  arrow.lineTo(0, -.08);
  arrow.lineTo(.38, .17);
  arrow.lineTo(.38, 0);
  arrow.lineTo(0, -.27);
  arrow.lineTo(-.38, 0);
  const marker = new THREE.Mesh(new THREE.ShapeGeometry(arrow),
    new THREE.MeshBasicMaterial({ color: 0xffdf16, side: THREE.DoubleSide, toneMapped: false }));
  marker.name = 'marker';
  marker.position.y = 1.95;

  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, .04, .38),
    new THREE.MeshBasicMaterial({ color: 0xffcd53, toneMapped: false }), 36);
  const particle = new THREE.Object3D();
  sparks.frustumCulled = false;
  scene.add(sparks);

  const cars = [];
  function getCar(i) {
    if (!cars[i]) {
      const car = rival.scene.clone();
      car.traverse(node => {
        if (!node.isMesh) return;
        node.material = finishes[node.name] ?? colors[0];
        node.castShadow = node.name === 'paint';
      });
      car.add(shadow.clone(), marker.clone());
      scene.add(car);
      cars.push(car);
    }
    return cars[i];
  }

  let quality = 1;
  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2050000 / (width * height))) * quality);
    renderer.setSize(width, height);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  let frames = 0;
  let seconds = 0;
  let prevX = 0;

  function render(race, input, dt, countdown) {
    if (dt > 0 && !countdown) {
      seconds += dt;
      frames++;
      if (seconds > 2) {
        const fps = frames / seconds;
        const next = fps < 35 ? Math.max(.62, quality - .14) : fps > 57 ? Math.min(1, quality + .04) : quality;
        if (quality !== next) {
          quality = next;
          renderer.shadowMap.enabled = quality > .7;
          resize();
        }
        seconds = frames = 0;
      }
    }
    const { x, distance, time, speed, impact, boosting } = race;
    const path = roadAt(distance);
    const turn = dt && time ? THREE.MathUtils.clamp((x - prevX) / dt / 11, -1, 1) : 0;
    prevX = x;
    const ease = time ? 1 - Math.exp(-dt * 13) : 1;
    actor.position.set(x, .01, 0);
    actor.rotation.y += (-turn * .17 - actor.rotation.y) * ease;
    actor.rotation.z += (turn * .033 - actor.rotation.z) * ease;
    actor.rotation.x = input.brake ? -.014 : boosting ? .012 : 0;
    for (const wheel of player.wheels) wheel.rotation.x -= speed * dt / .35;
    for (const wheel of player.frontPivots) {
      wheel.rotation.order = 'YXZ';
      wheel.rotation.y = -turn * .2;
    }
    player.tailBarMat.emissiveIntensity = input.brake ? 5 : 1.1;
    for (const spr of player.brakeGlowSprites) {
      spr.material.opacity = input.brake ? .98 : .33;
      const size = input.brake ? .86 : .48;
      spr.scale.set(size, size * .72, 1);
    }
    for (const flame of player.exhaustFlames) {
      flame.material.opacity = boosting ? .96 : 0;
      flame.scale.z = 1.6 + .7 * Math.sin(time * 66);
    }

    sparks.visible = impact > .85 && race.mode === 'sprint';
    if (sparks.visible) {
      const age = 1.5 - impact;
      for (let i = 0; i < sparks.count; i++) {
        const vx = Math.sin(i * 42) * 9;
        const vy = 3 + (i % 5) * 1.5;
        particle.position.set(race.impactX + vx * age, .6 + vy * age - 13 * age * age, -2 + age * (4 + i % 12));
        particle.rotation.set(-.4 + age * 2, vx / 9, 0);
        particle.scale.setScalar(1 - age / .65);
        particle.updateMatrix();
        sparks.setMatrixAt(i, particle.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    let visible = 0;
    for (const other of race.cars) {
      const ahead = other.distance - distance;
      if (ahead < -3 || ahead > 240) continue;
      const car = getCar(visible++);
      car.visible = true;
      car.getObjectByName('marker').visible = !!other.rival && ahead > 2;
      car.getObjectByName('paint').material = colors[other.paint];
      car.position.set(other.x + path.x(ahead), .01, -ahead);
      car.rotation.y = path.yaw(ahead) - .05 * (other.lane * LANE_WIDTH - other.x);
    }
    for (let i = visible; i < cars.length; i++) cars[i].visible = false;

    const portrait = Math.min(1, Math.max(0, (1 - camera.aspect) * 2));
    const shake = Math.max(0, impact - 1.08) * .27;
    const fov = 51 + 22 * portrait + (speed - 32) * .12 + (boosting ? 4 : 0);
    camera.fov += (fov - camera.fov) * ease * (time ? .42 : 1);
    camera.updateProjectionMatrix();
    camera.position.x += (x * (.82 - portrait * .08) - camera.position.x) * ease;
    camera.position.y = 2.82 + portrait * 1.13 + Math.sin(time * 107) * shake;
    camera.position.z = 6.85 + portrait * 2.4 + countdown * .65;
    camera.lookAt(x * .65 + path.x(27) * .5, .65, -12);
    updateTrack(distance, path, camera, race.mode === 'sprint');
    renderer.render(scene, camera);
  }

  function dispose() {
    observer.disconnect();
    const resources = new Set([env, sky, ...colors, ...Object.values(finishes)]);
    scene.traverse(node => {
      if (node.isLight) node.shadow?.dispose();
      if (node.isInstancedMesh) resources.add(node);
      if (!node.material) return;
      resources.add(node.geometry);
      resources.add(node.material);
      for (const prop of Object.values(node.material)) if (prop?.isTexture) resources.add(prop);
    });
    resources.forEach(r => r.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { render, dispose };
}