import * as THREE from 'three';
import {
  createAsphaltMaps,
  createGrassTexture,
  createCurbTexture,
  createGantrySignTexture,
} from './textures';

export const LANE_WIDTH = 3.5;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_WIDTH = LANE_WIDTH * 3 + 1.8;
export const ROAD_LENGTH = 300;
export const MIN_SPEED = 22;
export const MAX_SPEED = 104;
export const BASE_START_SPEED = 40;

export const ENEMY_COLORS = [
  0xdc2626, // Crimson Red
  0xf59e0b, // Sunburst Amber
  0x10b981, // Emerald Metallic
  0x7c3aed, // Royal Violet
  0xf97316, // McLaren Orange
  0xf1f5f9, // Pearl White
  0x334155, // Gunmetal Slate
  0xec4899, // Magenta Pearl
];

/**
 * Creates a vibrant sunny coastal sky dome with a glowing sun disc & horizon haze.
 */
export function createSkyDome() {
  const skyGeo = new THREE.SphereGeometry(260, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0284c7) },
      midColor: { value: new THREE.Color(0x38bdf8) },
      horizonColor: { value: new THREE.Color(0xffe9c7) },
      sunDir: { value: new THREE.Vector3(0.38, 0.28, -0.88).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));

        // Warm atmospheric sun glow & crisp sun disc
        float s = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.9, 0.72) * pow(s, 14.0) * 0.28;
        col += vec3(1.0, 0.97, 0.9) * pow(s, 520.0) * 1.15;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

/**
 * Builds fluffy stylized clouds that drift lazily overhead.
 */
export function createClouds(scene) {
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    fog: false,
  });

  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const r = 4.5 + Math.random() * 4;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set(
        (p - puffs / 2) * 5.2,
        Math.random() * 1.8,
        (Math.random() - 0.5) * 3.2
      );
      puff.scale.set(1.35, 0.58, 1.0);
      cloud.add(puff);
    }
    const side = i % 2 === 0 ? -1 : 1;
    cloud.position.set(
      side * (16 + Math.random() * 75),
      32 + Math.random() * 24,
      -40 - i * 16
    );
    scene.add(cloud);
    clouds.push(cloud);
  }
  return clouds;
}

/**
 * Builds lush layered trees (mix of rounded oak/broadleaf & evergreen pines).
 */
function createLushTree(index) {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e1e,
    roughness: 0.92,
  });

  if (index % 3 === 0) {
    // Stylized rounded broadleaf / oak tree
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 2.8, 8),
      trunkMat
    );
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    tree.add(trunk);

    const greens = [0x228b22, 0x16a34a, 0x3f9142, 0x4d9a3a];
    const mainColor = greens[index % greens.length];
    const leafMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      roughness: 0.85,
      flatShading: true,
    });

    const crownMain = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), leafMat);
    crownMain.position.set(0, 3.8, 0);
    crownMain.scale.set(1.15, 0.95, 1.05);
    crownMain.castShadow = true;
    tree.add(crownMain);

    const sidePuff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), leafMat);
    sidePuff1.position.set(-1.05, 3.3, 0.45);
    sidePuff1.castShadow = true;
    tree.add(sidePuff1);

    const sidePuff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), leafMat);
    sidePuff2.position.set(1.0, 3.4, -0.35);
    sidePuff2.castShadow = true;
    tree.add(sidePuff2);
  } else {
    // Multi-tier sculpted evergreen pine tree
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.2, 8),
      trunkMat
    );
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    tree.add(trunk);

    const pineColors = [0x14532d, 0x166534, 0x15803d];
    const leafMat = new THREE.MeshStandardMaterial({
      color: pineColors[index % pineColors.length],
      roughness: 0.82,
      flatShading: true,
    });

    const tiers = [
      { r: 1.9, h: 2.6, y: 2.8 },
      { r: 1.48, h: 2.3, y: 4.15 },
      { r: 1.0, h: 2.0, y: 5.35 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), leafMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      tree.add(cone);
    }
  }

  return tree;
}

/**
 * Builds distant rolling sunlit mountain ridges framing the horizon.
 */
function createDistantHills(scene) {
  const hillMatNear = new THREE.MeshStandardMaterial({
    color: 0x3b8c52,
    roughness: 0.95,
    flatShading: true,
  });
  const hillMatFar = new THREE.MeshStandardMaterial({
    color: 0x629bb8,
    roughness: 0.95,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.9,
    flatShading: true,
  });

  const hills = [];
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const isFar = i % 3 === 0;
    const radius = isFar ? 24 + Math.random() * 14 : 16 + Math.random() * 12;
    const height = isFar ? 28 + Math.random() * 18 : 12 + Math.random() * 10;

    const peak = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7),
      isFar ? hillMatFar : hillMatNear
    );
    cone.position.y = height / 2 - 1;
    peak.add(cone);

    if (isFar && height > 34) {
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.34, height * 0.32, 7),
        snowMat
      );
      cap.position.y = height * 0.84 - 1;
      peak.add(cap);
    }

    const x = side * (ROAD_WIDTH / 2 + (isFar ? 72 : 44) + Math.random() * 28);
    peak.position.set(x, 0, 10 - i * 15);
    scene.add(peak);
    hills.push(peak);
  }
  return hills;
}

/**
 * Builds sleek highway streetlights flanking both edges of the road.
 */
function createLightPoles(scene) {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.72,
    roughness: 0.36,
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const poles = [];
  const count = 16;
  const spacing = 22;

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const group = new THREE.Group();

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 7.6, 8),
      poleMat
    );
    shaft.position.y = 3.8;
    group.add(shaft);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.14, 0.18),
      poleMat
    );
    arm.position.set(-side * 1.2, 7.5, 0);
    group.add(arm);

    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.1, 0.28),
      lampGlowMat
    );
    fixture.position.set(-side * 2.25, 7.42, 0);
    group.add(fixture);

    group.position.set(side * (ROAD_WIDTH / 2 + 2.35), 0, 20 - i * spacing);
    scene.add(group);
    poles.push(group);
  }
  return { poles, totalSpan: count * spacing };
}

/**
 * Builds dramatic overhead highway gantry arches with directional signs.
 */
function createHighwayGantries(scene) {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.8,
    roughness: 0.3,
  });

  const signTexts = [
    ['APEX HIGHWAY 01', '← COAST   |   CITY CENTER →'],
    ['EXPRESSWAY NORTH', 'NEXT EXIT 2.4 KM'],
  ];

  const gantries = [];
  const span = ROAD_WIDTH + 5.6;

  signTexts.forEach(([title, sub], idx) => {
    const g = new THREE.Group();

    // Left & right support pillars
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.3, 8.2, 10),
        steelMat
      );
      pillar.position.set(side * (span / 2), 4.1, 0);
      pillar.castShadow = true;
      g.add(pillar);
    }

    // Horizontal truss beam
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(span + 0.6, 0.55, 0.55),
      steelMat
    );
    beam.position.set(0, 7.9, 0);
    g.add(beam);

    // Reflective green highway sign facing player
    const signTex = createGantrySignTexture(title, sub);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 2.0, 0.16),
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    sign.position.set(0, 7.45, 0.35);
    g.add(sign);

    g.position.set(0, 0, -90 - idx * 145);
    scene.add(g);
    gantries.push(g);
  });

  return gantries;
}

/**
 * Sets up the entire scrolling highway world and returns updatable object groups.
 */
export function buildEnvironment(scene) {
  // Sky dome
  scene.add(createSkyDome());

  // Ground (textured sunlit grass)
  const grassTex = createGrassTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(460, ROAD_LENGTH * 2),
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.06, -ROAD_LENGTH / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  // Outer paved shoulder deck under road
  const shoulder = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH + 3.2, ROAD_LENGTH),
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.92,
    })
  );
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.set(0, -0.02, -ROAD_LENGTH / 2 + 24);
  shoulder.receiveShadow = true;
  scene.add(shoulder);

  // Main textured asphalt road
  const { map: asphaltMap, bumpMap: asphaltBump } = createAsphaltMaps();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.08,
  });
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH),
    roadMat
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -ROAD_LENGTH / 2 + 24);
  road.receiveShadow = true;
  scene.add(road);

  // Red & white racing rumble curbs on both edges
  const curbTex = createCurbTexture();
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const curbGeo = new THREE.BoxGeometry(0.58, 0.09, ROAD_LENGTH);
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(side * (ROAD_WIDTH / 2 + 0.25), 0.025, -ROAD_LENGTH / 2 + 24);
    curb.receiveShadow = true;
    scene.add(curb);
  }

  // Brushed steel guardrails on both outer shoulders
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.78,
    roughness: 0.28,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.65,
    roughness: 0.45,
  });
  const railGeo = new THREE.BoxGeometry(0.14, 0.34, ROAD_LENGTH);
  const railPosts = [];
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(side * (ROAD_WIDTH / 2 + 1.55), 0.72, -ROAD_LENGTH / 2 + 24);
    scene.add(rail);

    for (let i = 0; i < 36; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), postMat);
      post.position.set(side * (ROAD_WIDTH / 2 + 1.62), 0.42, 22 - i * 8);
      scene.add(post);
      railPosts.push(post);
    }
  }

  // Solid crisp outer edge lines
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const edgeGeo = new THREE.PlaneGeometry(0.24, ROAD_LENGTH);
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(edgeGeo, whiteLineMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(side * (ROAD_WIDTH / 2 - 0.36), 0.012, -ROAD_LENGTH / 2 + 24);
    scene.add(edge);
  }

  // Scrolling dashed lane dividers + amber/white cat's-eye road studs
  const dashGeo = new THREE.PlaneGeometry(0.2, 3.8);
  const studGeo = new THREE.BoxGeometry(0.18, 0.04, 0.24);
  const studMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const laneDashes = [];
  const roadStuds = [];
  const dashSpacing = 9;
  const dashCount = Math.ceil(ROAD_LENGTH / dashSpacing);

  for (let i = 0; i < dashCount; i++) {
    const z = 24 - i * dashSpacing;
    for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
      const dash = new THREE.Mesh(dashGeo, whiteLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.014, z);
      scene.add(dash);
      laneDashes.push(dash);

      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(x, 0.02, z + dashSpacing * 0.5);
      scene.add(stud);
      roadStuds.push(stud);
    }
  }

  // Lush roadside trees
  const trees = [];
  const treeCount = 44;
  const treeSpacing = 6.2;
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tree = createLushTree(i);
    tree.position.set(
      side * (ROAD_WIDTH / 2 + 5.8 + Math.random() * 18),
      0,
      20 - i * treeSpacing
    );
    tree.rotation.y = Math.random() * Math.PI * 2;
    tree.scale.setScalar(0.85 + Math.random() * 0.55);
    scene.add(tree);
    trees.push(tree);
  }

  // Distant hills, clouds, streetlights, and highway gantries
  const hills = createDistantHills(scene);
  const clouds = createClouds(scene);
  const { poles, totalSpan: poleSpan } = createLightPoles(scene);
  const gantries = createHighwayGantries(scene);

  return {
    asphaltMap,
    asphaltBump,
    grassTex,
    curbTex,
    laneDashes,
    roadStuds,
    railPosts,
    trees,
    hills,
    clouds,
    poles,
    gantries,
    dashTotalSpan: dashCount * dashSpacing,
    treeTotalSpan: treeCount * treeSpacing,
    poleSpan,
  };
}
