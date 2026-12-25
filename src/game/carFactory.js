import * as THREE from 'three';
import {
  createContactShadowTexture,
  createGlowTexture,
  createLicensePlateTexture,
  createTireTreadTexture,
} from './textures';

// Lazily initialized shared GPU assets so all cars stay ultra-fast
let sharedAssets = null;

function getSharedCarAssets() {
  if (sharedAssets) return sharedAssets;

  const tireTread = createTireTreadTexture();
  const shadowTex = createContactShadowTexture();
  const redGlowTex = createGlowTexture('rgba(235, 16, 28, 0.95)', 'rgba(200, 0, 0, 0)');
  const whiteGlowTex = createGlowTexture('rgba(255, 252, 225, 0.9)', 'rgba(255, 240, 180, 0)');
  const flameGlowTex = createGlowTexture('rgba(125, 211, 252, 0.95)', 'rgba(37, 99, 235, 0)');

  sharedAssets = {
    shadowTex,
    redGlowTex,
    whiteGlowTex,
    flameGlowTex,
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      map: tireTread,
      roughness: 0.88,
      metalness: 0.05,
    }),
    carbonMat: new THREE.MeshPhysicalMaterial({
      color: 0x151820,
      roughness: 0.34,
      metalness: 0.35,
      clearcoat: 0.7,
      clearcoatRoughness: 0.18,
    }),
    trimDarkMat: new THREE.MeshStandardMaterial({
      color: 0x0f1218,
      roughness: 0.55,
      metalness: 0.25,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.98,
    }),
    alloyMat: new THREE.MeshStandardMaterial({
      color: 0xd8dee9,
      roughness: 0.2,
      metalness: 0.92,
    }),
    alloyDarkMat: new THREE.MeshStandardMaterial({
      color: 0x374151,
      roughness: 0.35,
      metalness: 0.82,
    }),
    brakeDiscMat: new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.42,
      metalness: 0.85,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x050811,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      envMapIntensity: 0.72,
    }),
    headlightMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8d6,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    }),
    drlMat: new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    reverseMat: new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    }),
  };

  return sharedAssets;
}

/**
 * Helper to create a glossy metallic clearcoat car-paint material.
 */
function createPaintMaterial(color, metalness = 0.68, roughness = 0.22) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 0.95,
    envMapIntensity: 1.35,
  });
}

/**
 * Extrudes a side-view 2D silhouette centered around X=0 facing forward (-Z).
 * In the 2D shape: x = forward/rear axis (+x becomes rear +Z, -x becomes front -Z),
 * y = vertical height.
 */
function extrudeSideProfile(points, width, bevelSize = 0.1, bevelThickness = 0.1) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.1, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize,
    bevelThickness,
    curveSegments: 8,
  });

  // Center extrusion along Z then rotate Y so shape X aligns with world Z (+rear / -front)
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a high-detail spinning wheel with treaded rubber tire,
 * deep-dish barrel, machined twin-5-spoke alloy rim, brake rotor, and colored caliper.
 */
function createDetailedWheel({
  radius = 0.39,
  width = 0.32,
  isLeft = true,
  caliperColor = 0xe11d48,
  darkRim = false,
}) {
  const assets = getSharedCarAssets();
  const pivot = new THREE.Group(); // Steerable hub
  const spinGroup = new THREE.Group(); // Rotating wheel + rim

  // Rubber tire (cylinder rotated so axle is X)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, assets.tireMat);
  tire.castShadow = true;
  spinGroup.add(tire);

  // Inner tire sidewall chamfer ring
  const sideSign = isLeft ? -1 : 1;
  const rimRadius = radius * 0.67;

  // Recessed rim barrel
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.015, 24);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, assets.trimDarkMat);
  spinGroup.add(barrel);

  // Outer machined lip ring
  const lipGeo = new THREE.TorusGeometry(rimRadius, radius * 0.055, 8, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, darkRim ? assets.alloyDarkMat : assets.alloyMat);
  lip.position.x = sideSign * (width / 2 - 0.006);
  spinGroup.add(lip);

  // 5 twin alloy spokes (10 crisp bars)
  const spokeMat = darkRim ? assets.alloyDarkMat : assets.alloyMat;
  const spokeGeo = new THREE.BoxGeometry(0.036, rimRadius * 1.88, radius * 0.095);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.position.x = sideSign * (width / 2 - 0.03);
    spoke.rotation.x = angle;
    spinGroup.add(spoke);
  }

  // Center hub cap + chrome emblem nut
  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.21, 0.06, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, assets.carbonMat);
  hub.position.x = sideSign * (width / 2 - 0.018);
  spinGroup.add(hub);

  const nutGeo = new THREE.CylinderGeometry(radius * 0.09, radius * 0.09, 0.075, 12);
  nutGeo.rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, assets.chromeMat);
  nut.position.x = sideSign * (width / 2 - 0.018);
  spinGroup.add(nut);

  pivot.add(spinGroup);

  // Stationary brake rotor & painted caliper tucked inside the rim
  const discGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, 0.05, 20);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, assets.brakeDiscMat);
  disc.position.x = sideSign * (width / 2 - 0.085);
  pivot.add(disc);

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, radius * 0.38, radius * 0.26),
    new THREE.MeshStandardMaterial({
      color: caliperColor,
      roughness: 0.28,
      metalness: 0.4,
    })
  );
  caliper.position.set(sideSign * (width / 2 - 0.085), radius * 0.08, -radius * 0.32);
  pivot.add(caliper);

  return { pivot, spinGroup };
}

/**
 * Adds a sleek pair of sculpted side-view wing mirrors.
 */
function addSideMirrors(car, paintMat, halfWidth, y, z) {
  for (const side of [-1, 1]) {
    const mirrorGroup = new THREE.Group();
    const stalk = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.06, 0.12),
      paintMat
    );
    stalk.position.set(side * 0.06, -0.02, 0.02);
    mirrorGroup.add(stalk);

    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.17),
      paintMat
    );
    shell.position.set(side * 0.16, 0.04, 0);
    shell.rotation.y = side * -0.18;
    mirrorGroup.add(shell);

    mirrorGroup.position.set(side * halfWidth, y, z);
    car.add(mirrorGroup);
  }
}

/**
 * Adds a soft elliptical contact shadow right underneath the car.
 */
function addContactShadow(car, width = 2.5, length = 5.1) {
  const assets = getSharedCarAssets();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, length), assets.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  car.add(shadow);
}

/**
 * Adds a crisp license plate mesh to the rear (and optionally front).
 */
function addLicensePlate(car, text, z, y, bg, fg, stripe, facingBack = true) {
  const plateTex = createLicensePlateTexture(text, bg, fg, stripe);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.14),
    new THREE.MeshBasicMaterial({ map: plateTex })
  );
  plate.position.set(0, y, z);
  if (!facingBack) plate.rotation.y = Math.PI;
  car.add(plate);
}

/**
 * Builds the Hero Player Supercar (GT Apex Coupe) — sculpted aerodynamic body,
 * racing stripes, fastback glasshouse, carbon GT rear wing, rear diffuser,
 * quad exhausts with reactive boost flames, continuous LED lightbar,
 * brake light sprites, spinning alloy rims with red brake calipers, and steerable front wheels.
 */
export function createPlayerCar(bodyColor = 0x0260d4) {
  const assets = getSharedCarAssets();
  const car = new THREE.Group();
  const paintMat = createPaintMaterial(bodyColor, 0.78, 0.17);
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.2,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  // Lower aerodynamic sculpted body shell (extruded side silhouette)
  const lowerProfile = [
    [-2.24, 0.34], // front splitter nose
    [-2.14, 0.56], // bumper intake lip
    [-1.78, 0.74], // sloping hood start
    [-0.95, 0.88], // hood crest / cowl
    [0.9, 0.94],   // beltline rear haunch
    [1.72, 0.98],  // muscular rear fender peak
    [2.16, 0.88],  // tail deck edge
    [2.24, 0.62],  // rear fascia
    [2.12, 0.34],  // diffuser bottom edge
  ];
  const lowerBody = new THREE.Mesh(
    extrudeSideProfile(lowerProfile, 2.08, 0.11, 0.12),
    paintMat
  );
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  car.add(lowerBody);

  // Sculpted wide rear bumper haunches tucked smoothly into the rear quarter panels
  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 1.45, 18),
      paintMat
    );
    haunch.rotation.x = Math.PI / 2;
    haunch.scale.set(0.7, 1.0, 0.65);
    haunch.position.set(side * 0.94, 0.64, 1.38);
    haunch.castShadow = true;
    car.add(haunch);
  }

  // Sculpted fastback cabin & roofline
  const cabinProfile = [
    [-0.92, 0.84], // base of windshield
    [-0.22, 1.32], // windshield top
    [0.58, 1.34],  // sleek roof crown
    [1.56, 0.92],  // fastback rear deck slope
    [1.46, 0.82],
    [-0.86, 0.8],
  ];
  const cabin = new THREE.Mesh(
    extrudeSideProfile(cabinProfile, 1.54, 0.08, 0.09),
    paintMat
  );
  cabin.castShadow = true;
  car.add(cabin);

  // Dark smoked-tinted wrap-around glasshouse pushed cleanly past cabin bevel slopes
  const glassProfile = [
    [-1.02, 0.92],
    [-0.28, 1.34],
    [0.64, 1.36],
    [1.66, 0.98],
    [1.56, 0.9],
    [-0.94, 0.89],
  ];
  const glass = new THREE.Mesh(
    extrudeSideProfile(glassProfile, 1.62, 0.03, 0.03),
    assets.glassMat
  );
  car.add(glass);

  // Dark carbon-fiber roof cap sitting over the glasshouse for crisp A/B/C pillar framing
  const roofCapProfile = [
    [-0.27, 1.38],
    [0.64, 1.4],
    [0.7, 1.33],
    [-0.22, 1.32],
  ];
  const roofCap = new THREE.Mesh(
    extrudeSideProfile(roofCapProfile, 1.44, 0.03, 0.03),
    assets.carbonMat
  );
  car.add(roofCap);

  // Continuous sleek twin racing stripes across hood, roof, and rear deck lip
  for (const x of [-0.14, 0.14]) {
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 1.15), stripeMat);
    hoodStripe.position.set(x, 0.93, -1.48);
    hoodStripe.rotation.x = 0.16;
    car.add(hoodStripe);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.92), stripeMat);
    roofStripe.position.set(x, 1.435, 0.18);
    car.add(roofStripe);

    const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.56), stripeMat);
    deckStripe.position.set(x, 1.045, 1.98);
    deckStripe.rotation.x = -0.14;
    car.add(deckStripe);
  }

  // Sculpted front carbon splitter & aggressive intake grille
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.08, 0.62), assets.carbonMat);
  splitter.position.set(0, 0.25, -2.14);
  car.add(splitter);

  const sideSkirtGeo = new THREE.BoxGeometry(0.12, 0.09, 2.38);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(sideSkirtGeo, assets.carbonMat);
    skirt.position.set(side * 1.06, 0.26, 0);
    car.add(skirt);

    // Sculpted rear fender air intake accent
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.52), assets.trimDarkMat);
    vent.position.set(side * 1.06, 0.68, 0.58);
    car.add(vent);
  }

  // Prominent muscular fender arches curving cleanly OVER each wheel
  for (const side of [-1, 1]) {
    for (const z of [-1.34, 1.3]) {
      const flare = new THREE.Mesh(
        new THREE.CylinderGeometry(0.47, 0.47, 0.16, 20, 1, false, 0, Math.PI),
        paintMat
      );
      flare.rotation.z = Math.PI / 2;
      flare.position.set(side * 1.02, 0.46, z);
      car.add(flare);
    }
  }

  // Dramatic curved GT Carbon-Fiber Rear Wing / Spoiler
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.065, 0.46), assets.carbonMat);
  wingBlade.position.set(0, 1.44, 2.12);
  wingBlade.rotation.x = 0.16;
  wingBlade.castShadow = true;
  car.add(wingBlade);

  // Wing endplates painted to match car with crisp bevel look
  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.54), paintMat);
    endplate.position.set(side * 1.09, 1.42, 2.12);
    car.add(endplate);

    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.18), assets.carbonMat);
    strut.position.set(side * 0.46, 1.19, 2.06);
    strut.rotation.x = 0.2;
    car.add(strut);
  }

  // Sculpted rear carbon diffuser framing the fascia
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.12), assets.trimDarkMat);
  rearFascia.position.set(0, 0.66, 2.31);
  car.add(rearFascia);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.26, 0.24), assets.carbonMat);
  diffuser.position.set(0, 0.38, 2.28);
  car.add(diffuser);
  for (const fx of [-0.72, -0.34, 0.34, 0.72]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.24), assets.trimDarkMat);
    fin.position.set(fx, 0.37, 2.36);
    car.add(fin);
  }

  // Quad chrome exhaust tips + reactive boost flames
  const exhaustFlames = [];
  const pipeGeo = new THREE.CylinderGeometry(0.072, 0.076, 0.24, 14);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeInnerGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.25, 12);
  pipeInnerGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.075, 0.58, 10);
  flameGeo.rotateX(Math.PI / 2);

  for (const ex of [-0.64, -0.45, 0.45, 0.64]) {
    const pipe = new THREE.Mesh(pipeGeo, assets.chromeMat);
    pipe.position.set(ex, 0.39, 2.36);
    car.add(pipe);

    const inner = new THREE.Mesh(pipeInnerGeo, assets.trimDarkMat);
    inner.position.set(ex, 0.39, 2.375);
    car.add(inner);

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
    flame.position.set(ex, 0.39, 2.72);
    car.add(flame);
    exhaustFlames.push(flame);
  }

  // Razor-sharp pure crimson LED rear lightbar (zero orange shift under ACES)
  const tailBarMat = new THREE.MeshStandardMaterial({
    color: 0xb90000,
    emissive: 0xaa0000,
    emissiveIntensity: 1.85,
    roughness: 0.14,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 0.07), tailBarMat);
  tailBar.position.set(0, 0.84, 2.355);
  car.add(tailBar);

  const brakeGlowSprites = [];
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.125, 0.085), tailBarMat);
    pod.position.set(side * 0.72, 0.84, 2.36);
    car.add(pod);

    const glowMat = new THREE.SpriteMaterial({
      map: assets.redGlowTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(side * 0.72, 0.84, 2.46);
    glow.scale.set(0.92, 0.46, 1);
    car.add(glow);
    brakeGlowSprites.push(glow);
  }

  // High-mount F1-style center brake lamp in diffuser
  const f1Lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.06), tailBarMat);
  f1Lamp.position.set(0, 0.42, 2.41);
  car.add(f1Lamp);

  // Sculpted front headlights + LED DRLs
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.1), assets.headlightMat);
    head.position.set(side * 0.68, 0.63, -2.31);
    head.rotation.y = side * 0.16;
    car.add(head);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.105), assets.drlMat);
    drl.position.set(side * 0.68, 0.55, -2.32);
    drl.rotation.y = side * 0.16;
    car.add(drl);
  }

  // Side-view wing mirrors & crisp license plate
  addSideMirrors(car, paintMat, 0.82, 0.99, -0.68);
  addLicensePlate(car, 'APEX GT', 2.385, 0.62, '#0b1220', '#38bdf8', '#0284c7', true);
  addContactShadow(car, 2.75, 5.3);

  // High-detail wheels tucked flush inside the sculpted fenders
  const wheelCoords = [
    { x: -1.03, y: 0.39, z: -1.34, radius: 0.39, width: 0.32, left: true, front: true },
    { x: 1.03, y: 0.39, z: -1.34, radius: 0.39, width: 0.32, left: false, front: true },
    { x: -1.06, y: 0.41, z: 1.3, radius: 0.41, width: 0.38, left: true, front: false },
    { x: 1.06, y: 0.41, z: 1.3, radius: 0.41, width: 0.38, left: false, front: false },
  ];
  const wheels = [];
  const frontPivots = [];
  for (const cfg of wheelCoords) {
    const w = createDetailedWheel({
      radius: cfg.radius,
      width: cfg.width,
      isLeft: cfg.left,
      caliperColor: 0xef4444,
      darkRim: false,
    });
    w.pivot.position.set(cfg.x, cfg.y, cfg.z);
    car.add(w.pivot);
    wheels.push(w.spinGroup);
    if (cfg.front) frontPivots.push(w.pivot);
  }

  return {
    mesh: car,
    wheels,
    frontPivots,
    tailBarMat,
    brakeGlowSprites,
    exhaustFlames,
  };
}

const PLATE_LABELS = ['RSR 911', 'GT3 88', 'V12 PRO', 'M4 XDR', 'TURBO 7', 'SPD 404', 'LUX 55'];

/**
 * Builds varied realistic traffic cars ('coupe', 'sedan', or 'suv').
 * All face forward (-Z) so red taillights and rear fascia face the player overtaking them.
 */
export function createTrafficCar(bodyColor, variant = 'coupe', seed = 0) {
  const assets = getSharedCarAssets();
  const car = new THREE.Group();
  const paintMat = createPaintMaterial(bodyColor, 0.58, 0.24);
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  let width = 1.9;
  let rearZ = 2.08;
  let plateY = 0.6;
  let tailY = 0.78;
  let wheelRadius = 0.37;
  let wheelPositions = [
    [-0.94, wheelRadius, -1.24, true],
    [0.94, wheelRadius, -1.24, false],
    [-0.94, wheelRadius, 1.24, true],
    [0.94, wheelRadius, 1.24, false],
  ];

  if (variant === 'suv') {
    width = 2.0;
    rearZ = 2.27;
    plateY = 0.72;
    tailY = 1.08;
    wheelRadius = 0.44;
    wheelPositions = [
      [-0.98, wheelRadius, -1.36, true],
      [0.98, wheelRadius, -1.36, false],
      [-0.98, wheelRadius, 1.36, true],
      [0.98, wheelRadius, 1.36, false],
    ];

    const bodyProfile = [
      [-2.18, 0.42],
      [-2.14, 0.96],
      [-1.12, 1.08],
      [-0.58, 1.72],
      [1.76, 1.74],
      [2.16, 1.18],
      [2.18, 0.48],
    ];
    const body = new THREE.Mesh(
      extrudeSideProfile(bodyProfile, width, 0.08, 0.09),
      paintMat
    );
    body.castShadow = true;
    car.add(body);

    // Privacy glass band extending past bevels for crisp visible windshield & rear glass
    const glassProfile = [
      [-1.16, 1.1],
      [-0.63, 1.71],
      [1.74, 1.72],
      [2.17, 1.18],
      [2.12, 1.06],
      [-1.08, 1.06],
    ];
    car.add(
      new THREE.Mesh(
        extrudeSideProfile(glassProfile, width - 0.08, 0.04, 0.04),
        assets.glassMat
      )
    );

    // Chrome roof rails
    for (const side of [-0.68, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.15), assets.chromeMat);
      rail.position.set(side, 1.85, 0.56);
      car.add(rail);
    }

    // Rear lower skid plate
    const skid = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.12), assets.alloyMat);
    skid.position.set(0, 0.48, rearZ + 0.02);
    car.add(skid);

    addSideMirrors(car, paintMat, 0.92, 1.12, -0.78);
    addContactShadow(car, 2.65, 5.15);
  } else if (variant === 'sedan') {
    width = 1.92;
    rearZ = 2.27;
    plateY = 0.64;
    tailY = 0.86;
    wheelRadius = 0.37;
    wheelPositions = [
      [-0.95, wheelRadius, -1.32, true],
      [0.95, wheelRadius, -1.32, false],
      [-0.95, wheelRadius, 1.32, true],
      [0.95, wheelRadius, 1.32, false],
    ];

    const lowerProfile = [
      [-2.18, 0.36],
      [-2.12, 0.72],
      [-1.12, 0.88],
      [1.36, 0.94],
      [2.12, 0.88],
      [2.18, 0.38],
    ];
    const lower = new THREE.Mesh(
      extrudeSideProfile(lowerProfile, width, 0.08, 0.08),
      paintMat
    );
    lower.castShadow = true;
    car.add(lower);

    const cabinProfile = [
      [-1.06, 0.86],
      [-0.44, 1.42],
      [0.72, 1.44],
      [1.46, 0.92],
    ];
    const cabin = new THREE.Mesh(
      extrudeSideProfile(cabinProfile, 1.56, 0.06, 0.07),
      paintMat
    );
    cabin.castShadow = true;
    car.add(cabin);

    const glassProfile = [
      [-1.1, 0.92],
      [-0.47, 1.41],
      [0.74, 1.43],
      [1.52, 0.96],
    ];
    car.add(
      new THREE.Mesh(
        extrudeSideProfile(glassProfile, 1.62, 0.03, 0.03),
        assets.glassMat
      )
    );

    addSideMirrors(car, paintMat, 0.86, 0.99, -0.72);
    addContactShadow(car, 2.52, 5.1);
  } else {
    // Sleek Sport Coupe
    rearZ = 2.15;
    plateY = 0.62;
    tailY = 0.82;
    const lowerProfile = [
      [-2.06, 0.34],
      [-1.98, 0.68],
      [-0.95, 0.84],
      [1.1, 0.9],
      [1.98, 0.84],
      [2.06, 0.36],
    ];
    const lower = new THREE.Mesh(
      extrudeSideProfile(lowerProfile, width, 0.08, 0.08),
      paintMat
    );
    lower.castShadow = true;
    car.add(lower);

    const cabinProfile = [
      [-0.86, 0.82],
      [-0.18, 1.32],
      [0.58, 1.33],
      [1.46, 0.88],
    ];
    const cabin = new THREE.Mesh(
      extrudeSideProfile(cabinProfile, 1.5, 0.06, 0.07),
      paintMat
    );
    cabin.castShadow = true;
    car.add(cabin);

    const glassProfile = [
      [-0.9, 0.89],
      [-0.21, 1.31],
      [0.6, 1.32],
      [1.52, 0.92],
    ];
    car.add(
      new THREE.Mesh(
        extrudeSideProfile(glassProfile, 1.56, 0.03, 0.03),
        assets.glassMat
      )
    );

    // Subtle ducktail lip spoiler
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.24), assets.carbonMat);
    lip.position.set(0, 0.97, 2.02);
    lip.rotation.x = 0.2;
    car.add(lip);

    addSideMirrors(car, paintMat, 0.82, 0.96, -0.64);
    addContactShadow(car, 2.48, 4.9);
  }

  // Rear taillights + soft glow (facing the player!)
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.07), tailMat);
    tail.position.set(side * (width * 0.34), tailY, rearZ + 0.01);
    car.add(tail);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: assets.redGlowTex,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.position.set(side * (width * 0.34), tailY, rearZ + 0.09);
    glow.scale.set(0.75, 0.42, 1);
    car.add(glow);

    // Forward headlights (pointing down the road away from camera)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.06), assets.headlightMat);
    head.position.set(side * (width * 0.33), tailY - 0.16, -rearZ + 0.02);
    car.add(head);
  }

  // Rear exhaust pipes
  const exhaustGeo = new THREE.CylinderGeometry(0.055, 0.058, 0.18, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-0.52, 0.52]) {
    const exMesh = new THREE.Mesh(exhaustGeo, assets.chromeMat);
    exMesh.position.set(ex, 0.38, rearZ + 0.03);
    car.add(exMesh);
  }

  // License plate
  const label = PLATE_LABELS[seed % PLATE_LABELS.length];
  addLicensePlate(car, label, rearZ + 0.03, plateY, '#f8fafc', '#0f172a', '#dc2626', true);

  // Wheels
  const wheels = [];
  for (const [x, y, z, left] of wheelPositions) {
    const w = createDetailedWheel({
      radius: wheelRadius,
      width: variant === 'suv' ? 0.33 : 0.28,
      isLeft: left,
      caliperColor: 0xf59e0b,
      darkRim: variant === 'suv',
    });
    w.pivot.position.set(x, y, z);
    car.add(w.pivot);
    wheels.push(w.spinGroup);
  }

  return { mesh: car, wheels, wheelRadius };
}
