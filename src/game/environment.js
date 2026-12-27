import * as THREE from 'three';
import { LENGTH } from './race';
import { createAsphaltMaps } from './textures';

// The road is sampled in a frame aligned with the tangent at the player's position.
function route(d) {
  return 35 * Math.sin(d / 138) + 9 * Math.sin(d / 69) + 14 * Math.sin(d / 295);
}
export function roadAt(distance) {
  const origin = route(distance);
  const slope = (route(distance + .5) - route(distance - .5));
  return {
    x: ahead => route(distance + ahead) - origin - ahead * slope,
    yaw: ahead => -Math.atan(route(distance + ahead + .5) - route(distance + ahead - .5) - slope),
    slope,
  };
}

function asphalt() {
  const { map, bumpMap } = createAsphaltMaps();
  const ctx = map.image.getContext('2d');
  const paint = (x, width, color, height = 512, y = 0) => {
    ctx.fillStyle = color;
    ctx.fillRect((x / 14 + .5) * 512, y, width / 14 * 512, height);
  };
  for (const sign of [-1, 1]) {
    paint(sign * 1.825 - .075, .15, '#fff8e9', 187);
    paint(sign * 5.75 - .075, .15, '#fdf5de');
    paint(sign * 6.05 - .05, .1, '#ffae15');
    paint(sign * 6.62 - .34, .68, '#23232a');
    for (let k = 0; k < 8; k++) {
      paint(sign * 6.45 - .2, .4, k % 2 ? '#d93520' : '#eee7de',64,k*64);
    }
  }
  map.repeat.set(1, 1);
  bumpMap.repeat.set(1, 1);
  bumpMap.anisotropy = 4;
  return new THREE.MeshPhongMaterial({
    map, bumpMap, bumpScale: .012, shininess: 14, specular: 0x77503b,
  });
}

function bannerTexture(finish) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#10131c';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#ffdc1f';
  for (let i = 0; i < 32; i++) {
    if (i > 6 && i < 25) continue;
    for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(i*32, j*32, 32, 32);
  }
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 80px Arial';
  ctx.fillText(finish ? 'FINISH' : 'APEX RUSH', 512, 98);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildGate(scene, finish) {
  const gate = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x33323b });
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(.34, 6, .5), metal);
    pole.position.set(side * 6.6, 3, 0);
    gate.add(pole);
  }
  const sign = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.72, .48),
    new THREE.MeshBasicMaterial({ map: bannerTexture(finish), toneMapped: false }));
  sign.position.y = 5.9;
  gate.add(sign);
  scene.add(gate);
  return gate;
}

export function buildEnvironment(scene, sky, scenery, rock) {
  scene.background = sky;
  scene.fog = new THREE.Fog(0xffac67, 68, 275);
  const sunlight = new THREE.DirectionalLight(0xffb068, 3.4);
  sunlight.position.set(17, 14, -38);
  sunlight.target.position.z = -10;
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunlight.shadow.camera, { left: -21, right: 21, top: 16, bottom: -16, near: .1, far: 86 });
  sunlight.shadow.normalBias = .035;
  sunlight.shadow.bias = -.0003;
  scene.add(sunlight, sunlight.target, new THREE.HemisphereLight(0xffe9ef, 0x694550, 1.04));
  const fill = new THREE.DirectionalLight(0xffdcc4, 1.22);
  fill.position.set(-7, 9, 4);
  scene.add(fill);

  // A continuous ribbon avoids seams on bends. UVs advance with true track distance.
  const geo = new THREE.PlaneGeometry(14, 288, 1, 144);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -120);
  const road = new THREE.Mesh(geo, asphalt());
  road.receiveShadow = true;
  scene.add(road);
  const { position, uv } = geo.attributes;
  const box = new THREE.BoxGeometry();
  const batch = (geometry, color, count, shadows = false, glow = false) => {
    const material = glow ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) :
      new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.castShadow = shadows;
    scene.add(mesh);
    return mesh;
  };
  const rails = batch(box, 0x706977, 144);
  const posts = batch(box, 0x393744, 144, true);
  const reflectors = batch(box, 0xffb02e, 144, false, true);
  const stems = batch(scenery.getObjectByName('Trunk').geometry, 0x583a31, 36, true);
  const leaves = batch(scenery.getObjectByName('Fronds').geometry, 0x263b2a, 36, true);
  // Project along the visible face of the outcrop. Offset the layers to hide repeats.
  const cliff = scenery.getObjectByName('Cliff').geometry;
  const vertices = cliff.attributes.position;
  const coords = new THREE.BufferAttribute(new Float32Array(vertices.count * 2), 2);
  for (let i = 0; i < vertices.count; i++) {
    coords.setXY(i, vertices.getZ(i) - vertices.getX(i) * .35, vertices.getY(i) * .94);
  }
  cliff.setAttribute('uv', coords);
  rock.wrapS = rock.wrapT = THREE.RepeatWrapping;
  rock.anisotropy = 4;
  rock.colorSpace = THREE.SRGBColorSpace;
  const cliffs = batch(cliff, 0xbac3d3, 36, true);
  const stones = batch(cliff, 0xe6d4bb, 60);
  cliffs.material.map = stones.material.map = rock;
  const gate = buildGate(scene, false);
  const finish = buildGate(scene, true);
  const obj = new THREE.Object3D();
  function place(mesh, i, x, y, z, w, h, l, yaw = 0) {
    obj.position.set(x, y, z);
    obj.scale.set(w, h, l);
    obj.rotation.y = yaw;
    obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
  }

  function update(distance, path, camera, sprint) {
    // Pan the backdrop with heading and keep its sea horizon at camera eye level.
    const h = Math.min(.96, .73 * camera.fov / 60, 2.43 / camera.aspect);
    const w = h * camera.aspect / 2.5;
    sky.repeat.set(w, h);
    sky.offset.set(THREE.MathUtils.clamp(.5 - w / 2 + path.slope * .18, 0, 1 - w),
      .31 - h * (.5 - Math.tan(camera.rotation.x) / (2 * Math.tan(camera.fov * Math.PI / 360))));
    for (let i = 0; i < position.count; i += 2) {
      const ahead = -position.getZ(i);
      const x = path.x(ahead);
      position.setX(i, x - 7);
      position.setX(i + 1, x + 7);
      const v = (distance % 12 + ahead) / 12;
      uv.setY(i, v);
      uv.setY(i + 1, v);
    }
    position.needsUpdate = uv.needsUpdate = true;
    for (let i = 0; i < 72; i++) {
      const d = i * 4 - 16 - distance % 4;
      const x = path.x(d);
      const yaw = path.yaw(d);
      for (const side of [-1, 1]) {
        const k = i * 2 + (side === 1 ? 1 : 0);
        const edge = x + side * 6.83;
        place(rails, k, edge, .62, -d, .14, .32, 4.1 / Math.cos(yaw), yaw);
        place(posts, k, edge + side * .1, .37, -d, .16, .84, .16, yaw);
        place(reflectors, k, edge - side * .09, .65, -d, .07, .12, .31, yaw);
      }
    }
    for (let i = 0; i < 36; i++) {
      const n = i + Math.floor(distance / 8);
      const d = i * 8 - 16 - distance % 8;
      const side = n % 3 === 1 ? -1 : 1;
      const s = .8 + .35 * Math.sin(n * 27) + .23 * Math.cos(n * 2);
      const z = d + 3 * Math.sin(n * 78);
      const x = path.x(z) + side * (8.7 + 1.1 * Math.sin(n * 3.73));
      place(stems, i, x, -.7, -z, s, s, s, n * 5);
      leaves.setMatrixAt(i, obj.matrix);
      const height = 10 + 6 * Math.sin(n * .43) + 3 * Math.cos(n * 4);
      place(cliffs, i, path.x(d) - 19, -2, -d, 11, height, 12, .18 * Math.sin(n));
    }
    for (let i = 0; i < 60; i++) {
      const d = i * 4 - 12 - distance % 4;
      const n = i + Math.floor(distance / 4);
      place(stones, i, path.x(d) - 10.5, -.8, -d, 3.3, 3 + 1.5 * Math.sin(n * 5), 4, .25);
    }
    for (const mesh of [rails, posts, reflectors, stems, leaves, cliffs, stones]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    function setGate(group, d) {
      group.visible = d < 240 && d > -9;
      group.position.set(path.x(d), 0, -d);
      group.rotation.y = path.yaw(d);
    }
    setGate(gate, Math.ceil((distance - 114) / 1000) * 1000 + 105 - distance);
    setGate(finish, sprint ? LENGTH - distance : 999);
  }
  return update;
}