import * as THREE from 'three';

/**
 * Deterministic PRNG so textures look consistent across renders.
 */
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates high-detail tileable asphalt diffuse + bump + roughness maps
 * with realistic aggregate grain and subtle lane tire-wear streaks.
 */
export function createAsphaltMaps() {
  const size = 512;
  const rng = mulberry32(42);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Rich charcoal-slate asphalt base
  cCtx.fillStyle = '#333b46';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle longitudinal tire-track polishing in all 3 lanes
  const laneCenters = [0.22, 0.5, 0.78];
  for (const lc of laneCenters) {
    for (const offset of [-0.065, 0.065]) {
      const x = (lc + offset) * size;
      const grad = cCtx.createLinearGradient(x - 24, 0, x + 24, 0);
      grad.addColorStop(0, 'rgba(18, 22, 28, 0)');
      grad.addColorStop(0.5, 'rgba(18, 22, 28, 0.28)');
      grad.addColorStop(1, 'rgba(18, 22, 28, 0)');
      cCtx.fillStyle = grad;
      cCtx.fillRect(x - 24, 0, 48, size);
    }
  }

  // Fine mineral aggregate noise
  for (let i = 0; i < 24000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = rng();
    const s = rng() < 0.8 ? 1 : 2;
    if (v > 0.65) {
      const bright = Math.floor(80 + rng() * 65);
      cCtx.fillStyle = `rgba(${bright}, ${bright + 4}, ${bright + 10}, 0.25)`;
      bCtx.fillStyle = `rgba(220, 220, 220, 0.35)`;
    } else {
      const dark = Math.floor(20 + rng() * 32);
      cCtx.fillStyle = `rgba(${dark}, ${dark + 3}, ${dark + 8}, 0.28)`;
      bCtx.fillStyle = `rgba(40, 40, 40, 0.35)`;
    }
    cCtx.fillRect(x, y, s, s);
    bCtx.fillRect(x, y, s, s);
  }

  // Subtle vertical streaks so motion feels razor-fast
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const w = 1 + rng() * 3;
    cCtx.fillStyle =
      rng() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    cCtx.fillRect(x, 0, w, size);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 18);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 18);

  return { map, bumpMap };
}

/**
 * Generates vibrant sunlit meadow grass with subtle organic patches.
 */
export function createGrassTexture() {
  const size = 512;
  const rng = mulberry32(99);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3f8a3e';
  ctx.fillRect(0, 0, size, size);

  // Subtle striped sunlit variation perpendicular to the highway
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle =
      (y / 64) % 2 === 0 ? 'rgba(130, 195, 70, 0.14)' : 'rgba(25, 85, 35, 0.08)';
    ctx.fillRect(0, y, size, 64);
  }

  // Organic grass blades & dappled patches
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 18;
    ctx.fillStyle =
      rng() > 0.45 ? 'rgba(116, 184, 62, 0.12)' : 'rgba(34, 92, 42, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 5000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(170, 220, 95, 0.22)' : 'rgba(22, 68, 28, 0.24)';
    ctx.fillRect(x, y, 2, 4 + rng() * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates crisp red-and-white racing rumble strip texture.
 */
export function createCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e11d48';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 128, 64, 128);

  // Subtle grime & scuffing along road edge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(54, 0, 10, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 52);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a soft elliptical contact shadow to ground cars firmly on the asphalt.
 */
export function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(128, 256, 20, 128, 256, 128);
  grad.addColorStop(0, 'rgba(5, 8, 16, 0.78)');
  grad.addColorStop(0.55, 'rgba(5, 8, 16, 0.42)');
  grad.addColorStop(1, 'rgba(5, 8, 16, 0)');

  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(0.95, 1.9);
  ctx.translate(-128, -256);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  ctx.restore();

  return new THREE.CanvasTexture(canvas);
}

/**
 * Generates a glowing radial sprite texture for headlights, taillights, and sun halo.
 */
export function createGlowTexture(innerColor = '#ffffff', outerColor = 'rgba(255,255,255,0)') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp stylized license plate texture.
 */
export function createLicensePlateTexture(text = 'APEX GT', bg = '#f8fafc', fg = '#0f172a', stripe = '#2563eb') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);

  // Left accent band
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 26, 64);

  // Crisp outer border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 140, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an overhead highway gantry sign texture.
 */
export function createGantrySignTexture(title, subtitle) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 512, 128);

  // Reflective white border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a realistic tire tread normal/bump canvas texture.
 */
export function createTireTreadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 256);

  // Circumferential rain grooves
  ctx.fillStyle = '#080a0e';
  ctx.fillRect(28, 0, 8, 256);
  ctx.fillRect(60, 0, 8, 256);
  ctx.fillRect(92, 0, 8, 256);

  // Subtle shoulder sipes
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = 5;
  for (let y = 0; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(26, y + 8);
    ctx.moveTo(128, y);
    ctx.lineTo(102, y + 8);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an outdoor sunlit sky environment cubemap via PMREMGenerator
 * so metallic clearcoat car paint reflects realistic blue sky, warm sun,
 * golden horizon, and dark asphalt underneath.
 */
export function createOutdoorEnvMap(renderer, sky) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Sky dome gradient sphere
  const skyGeo = new THREE.SphereGeometry(40, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      sunset: { value: sky },
      horizonColor: { value: new THREE.Color(0xf69b51) },
      groundColor: { value: new THREE.Color(0x27303f) },
      sunDir: { value: new THREE.Vector3(0.42, 0.36, -0.83).normalize() },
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
      uniform sampler2D sunset;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = d.y;
        vec3 col = h >= 0.0
          ? texture2D(sunset, vec2(.5 + atan(d.x, abs(d.z)) / 3.15, .31 + h * .69)).rgb * 1.6
          : mix(horizonColor, groundColor, pow(clamp(-h, 0.0, 1.0), 0.35));
        float sunAmt = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 14.0) * 0.9;
        col += vec3(1.0, 0.98, 0.9) * pow(sunAmt, 120.0) * 2.5;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp studio-like overhead sky-strip light cards for razor-sharp hood reflections
  const cardMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const topCard = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), cardMat);
  topCard.position.set(0, 16, -6);
  topCard.rotation.x = Math.PI / 2;
  envScene.add(topCard);

  const sideCard = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 5),
    new THREE.MeshBasicMaterial({ color: 0xdbeafe, toneMapped: false })
  );
  sideCard.position.set(-18, 7, -4);
  sideCard.lookAt(0, 0, 0);
  envScene.add(sideCard);

  const warmCard = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 5),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, toneMapped: false })
  );
  warmCard.position.set(18, 8, -14);
  warmCard.lookAt(0, 0, 0);
  envScene.add(warmCard);

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  envScene.children.forEach(mesh => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  return renderTarget;
}