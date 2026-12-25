import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { createOutdoorEnvMap } from '../game/textures';
import { createPlayerCar, createTrafficCar } from '../game/carFactory';
import { loadFerrariTemplate, createFerrariInstance } from '../game/supercarLoader';
import { SoundEngine } from '../game/soundEngine';
import { drawModernRadar } from '../game/radarRenderer';
import {
  LANES,
  LANE_WIDTH,
  ROAD_WIDTH,
  MIN_SPEED,
  MAX_SPEED,
  BASE_START_SPEED,
  ENEMY_COLORS,
  buildEnvironment,
} from '../game/environment';

const BEST_SCORE_KEY = 'apex_rush_best_score_v1';
const MUTE_KEY = 'apex_rush_muted_v1';
const TRAFFIC_VARIANTS = ['coupe', 'sedan', 'suv'];

function hexToCss(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export default function RacingGame() {
  const mountRef = useRef(null);
  const mapCanvasRef = useRef(null);
  const soundRef = useRef(null);
  const resetRef = useRef(null);
  const moveLaneRef = useRef(null);
  const inputRef = useRef({ up: false, down: false });

  const [score, setScore] = useState(0);
  const [distanceM, setDistanceM] = useState(0);
  const [topSpeedKmh, setTopSpeedKmh] = useState(Math.round(BASE_START_SPEED * 2.5));
  const [bestScore, setBestScore] = useState(() => {
    try {
      return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
    } catch {
      return 0;
    }
  });
  const [speedKmh, setSpeedKmh] = useState(Math.round(BASE_START_SPEED * 2.5));
  const [isBoosting, setIsBoosting] = useState(false);
  const [isBraking, setIsBraking] = useState(false);
  const [activeSteer, setActiveSteer] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);
  const steerTimerRef = useRef(null);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      if (soundRef.current) {
        soundRef.current.unlock();
        soundRef.current.setMuted(next);
      }
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    soundRef.current?.unlock();
    resetRef.current?.();
  }, []);

  const handleSteer = useCallback((dir) => {
    soundRef.current?.unlock();
    setActiveSteer(dir < 0 ? 'left' : 'right');
    if (steerTimerRef.current) clearTimeout(steerTimerRef.current);
    steerTimerRef.current = setTimeout(() => setActiveSteer(null), 170);
    moveLaneRef.current?.(dir);
  }, []);

  const setThrottle = useCallback((key, value) => {
    soundRef.current?.unlock();
    inputRef.current[key] = value;
  }, []);

  // Sync mute changes into the SoundEngine instance
  useEffect(() => {
    if (soundRef.current) {
      soundRef.current.setMuted(muted);
    }
  }, [muted]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // --- Procedural Web Audio Engine ---
    const sound = new SoundEngine();
    sound.setMuted(muted);
    soundRef.current = sound;

    const unlockAudioOnce = () => sound.unlock();
    window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
    window.addEventListener('keydown', unlockAudioOnce, { passive: true });

    // --- Renderer with Filmic Tone Mapping & Soft Shadows ---
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    // --- Scene & Atmospheric Horizon Fog ---
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xffe9c7, 68, 220);

    const envTarget = createOutdoorEnvMap(renderer);
    scene.environment = envTarget.texture;

    // --- Responsive Camera Framing (keeps all 3 lanes & Ferrari visible on portrait phones!) ---
    const getCameraBaseline = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      if (aspect >= 1.0) {
        return { aspect, fov: 58, camY: 3.12, camZ: 7.4, lookY: 1.05, lookZ: -12 };
      }
      // Portrait mode: widen vertical FOV and pull camera back so all 3 lanes fit comfortably
      const portraitT = Math.max(0, Math.min(1, (1.0 - aspect) / 0.56));
      return {
        aspect,
        fov: 58 + portraitT * 24,
        camY: 3.12 + portraitT * 1.45,
        camZ: 7.4 + portraitT * 3.8,
        lookY: 1.05 - portraitT * 0.22,
        lookZ: -12 - portraitT * 4,
      };
    };

    let camBase = getCameraBaseline();

    const camera = new THREE.PerspectiveCamera(camBase.fov, camBase.aspect, 0.1, 400);
    camera.position.set(0, camBase.camY, camBase.camZ);
    camera.lookAt(0, camBase.lookY, camBase.lookZ);

    // --- Three-Point Sunlit Lighting ---
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.35);
    sunLight.position.set(22, 34, 16);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 120;
    sunLight.shadow.camera.left = -26;
    sunLight.shadow.camera.right = 26;
    sunLight.shadow.camera.top = 34;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    // --- Build Highway World ---
    const env = buildEnvironment(scene);

    // --- Player Supercar (instant fallback, upgraded to real Ferrari 458 GLB on load) ---
    let playerCar = createPlayerCar(0xd90429);
    let player = playerCar.mesh;
    scene.add(player);

    let ferrariTemplate = null;
    let disposed = false;

    const buildTrafficMesh = (color, variant, seed) => {
      if (ferrariTemplate) {
        return createFerrariInstance({
          baseModel: ferrariTemplate.baseModel,
          aoTex: ferrariTemplate.aoTex,
          bodyColor: color,
          isPlayer: false,
          rimColor: seed % 2 === 0 ? 0xe2e8f0 : 0x374151,
        });
      }
      return createTrafficCar(color, variant, seed);
    };

    // --- High-Speed Wind Streaks ---
    const speedLines = [];
    const streakGeo = new THREE.BoxGeometry(0.045, 0.045, 5.2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 20; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const streak = new THREE.Mesh(streakGeo, streakMat);
      streak.position.set(
        side * (4.2 + Math.random() * 5.2),
        0.9 + Math.random() * 3.8,
        -Math.random() * 60
      );
      scene.add(streak);
      speedLines.push(streak);
    }

    // --- Crash Sparks & Hood Smoke Particles ---
    const particles = [];
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.34);
    const smokeGeo = new THREE.DodecahedronGeometry(0.28, 0);

    function spawnCrashBurst(x, z) {
      const sparkColors = [0xfef08a, 0xf97316, 0xef4444, 0xffffff];
      for (let i = 0; i < 28; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: sparkColors[i % sparkColors.length],
          transparent: true,
          opacity: 1,
        });
        const p = new THREE.Mesh(sparkGeo, mat);
        p.position.set(
          x + (Math.random() - 0.5) * 1.4,
          0.7 + Math.random() * 0.8,
          z - 1.2 + (Math.random() - 0.5) * 1.4
        );
        const angle = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 12;
        p.userData = {
          vx: Math.cos(angle) * spd,
          vy: 3.5 + Math.random() * 7.5,
          vz: Math.sin(angle) * spd,
          life: 0.65 + Math.random() * 0.55,
          maxLife: 1.0,
          type: 'spark',
        };
        scene.add(p);
        particles.push(p);
      }
    }

    function spawnHoodSmoke(x, z) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.45,
        roughness: 1,
      });
      const puff = new THREE.Mesh(smokeGeo, mat);
      puff.position.set(
        x + (Math.random() - 0.5) * 0.7,
        1.05,
        z - 1.45 + (Math.random() - 0.5) * 0.5
      );
      puff.scale.setScalar(0.55 + Math.random() * 0.45);
      puff.userData = {
        vx: (Math.random() - 0.5) * 0.7,
        vy: 1.6 + Math.random() * 1.2,
        vz: 0.4 + Math.random() * 0.6,
        life: 1.4,
        maxLife: 1.4,
        type: 'smoke',
      };
      scene.add(puff);
      particles.push(puff);
    }

    // --- Game State ---
    let enemies = [];
    let currentLane = 1;
    let playerX = 0;
    let speed = BASE_START_SPEED;
    let baseSpeed = BASE_START_SPEED;
    let currentScore = 0;
    let totalDistance = 0;
    let maxRunSpeedKmh = Math.round(BASE_START_SPEED * 2.5);
    let spawnTimer = 0.75;
    let trafficSeed = 0;
    let isGameOver = false;
    let shakeTime = 0;
    let crashOrbitAngle = 0;
    let smokeTimer = 0;
    let lastUiUpdate = 0;
    let frameId = 0;

    function drawMiniMap(now) {
      const speedNorm = Math.max(
        0,
        (speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)
      );
      drawModernRadar({
        canvas: mapCanvasRef.current,
        playerX,
        laneWidth: LANE_WIDTH,
        enemies,
        totalDistance,
        speedNorm,
        isGameOver,
        now,
      });
    }

    function readBest() {
      try {
        return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
      } catch {
        return 0;
      }
    }

    function saveBest(val) {
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(val));
      } catch {
        // Ignore storage restrictions
      }
    }

    function resetGame() {
      for (const e of enemies) scene.remove(e.mesh);
      enemies = [];
      for (const p of particles) scene.remove(p);
      particles.length = 0;

      currentLane = 1;
      playerX = LANES[currentLane];
      player.position.set(playerX, 0, 0);
      player.rotation.set(0, 0, 0);

      baseSpeed = BASE_START_SPEED;
      speed = BASE_START_SPEED;
      currentScore = 0;
      totalDistance = 0;
      maxRunSpeedKmh = Math.round(BASE_START_SPEED * 2.5);
      spawnTimer = 0.85;
      isGameOver = false;
      shakeTime = 0;
      crashOrbitAngle = 0;
      smokeTimer = 0;
      sound.currentGear = 1;
      inputRef.current.up = false;
      inputRef.current.down = false;

      camBase = getCameraBaseline();
      camera.fov = camBase.fov;
      camera.position.set(0, camBase.camY, camBase.camZ);
      camera.lookAt(0, camBase.lookY, camBase.lookZ);
      camera.updateProjectionMatrix();

      // Seed 2 lively traffic cars ahead immediately so the road & radar feel alive
      const seedCars = [
        { lane: 0, z: -48, color: ENEMY_COLORS[0], variant: 'coupe' },
        { lane: 2, z: -84, color: ENEMY_COLORS[1], variant: 'suv' },
      ];
      for (const sc of seedCars) {
        const car = buildTrafficMesh(sc.color, sc.variant, trafficSeed++);
        car.mesh.position.set(LANES[sc.lane], 0, sc.z);
        scene.add(car.mesh);
        enemies.push({
          ...car,
          speed: 16 + Math.random() * 8,
          variant: sc.variant,
          colorHex: sc.color,
          colorCss: hexToCss(sc.color),
          passed: false,
        });
      }

      setScore(0);
      setDistanceM(0);
      setTopSpeedKmh(Math.round(speed * 2.5));
      setSpeedKmh(Math.round(speed * 2.5));
      setIsBoosting(false);
      setIsBraking(false);
      setActiveSteer(null);
      setGameOver(false);
      setIsNewBest(false);
    }

    function moveLane(dir) {
      if (isGameOver) return;
      const next = Math.max(0, Math.min(2, currentLane + dir));
      if (next !== currentLane) {
        currentLane = next;
        sound.playLaneShift(dir);
      }
    }

    function spawnEnemies() {
      const count = Math.random() < 0.36 ? 2 : 1;
      const available = [0, 1, 2];

      for (let i = 0; i < count; i++) {
        const pickIndex = Math.floor(Math.random() * available.length);
        const lane = available.splice(pickIndex, 1)[0];
        const color =
          ENEMY_COLORS[Math.floor(Math.random() * ENEMY_COLORS.length)];
        const variant =
          TRAFFIC_VARIANTS[Math.floor(Math.random() * TRAFFIC_VARIANTS.length)];
        const car = buildTrafficMesh(color, variant, trafficSeed++);
        car.mesh.position.set(LANES[lane], 0, -145 - Math.random() * 20);
        scene.add(car.mesh);

        enemies.push({
          ...car,
          speed: 14 + Math.random() * 11,
          variant,
          colorHex: color,
          colorCss: hexToCss(color),
          passed: false,
        });
      }
    }

    resetRef.current = resetGame;
    moveLaneRef.current = moveLane;

    // --- Keyboard Controls ---
    const onKeyDown = (e) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
      if (e.code === 'KeyM' && !e.repeat) {
        toggleMute();
        return;
      }
      if (e.code === 'KeyH' && !e.repeat) {
        sound.playHonk();
        return;
      }
      if (
        e.repeat &&
        ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
      ) {
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') handleSteer(-1);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') handleSteer(1);
      if (e.code === 'ArrowUp' || e.code === 'KeyW') inputRef.current.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS')
        inputRef.current.down = true;
      if (
        isGameOver &&
        (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')
      ) {
        resetGame();
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW')
        inputRef.current.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS')
        inputRef.current.down = false;
    };

    const onResize = () => {
      camBase = getCameraBaseline();
      camera.aspect = camBase.aspect;
      camera.fov = camBase.fov;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    // --- Intuitive Touch Swipe-to-Steer on the Road Canvas ---
    let swipeStartX = null;
    let swipeStartY = null;
    let swipeTriggered = false;

    const onTouchStart = (e) => {
      if (e.target.closest('button')) return;
      const touch = e.touches[0];
      if (!touch) return;
      swipeStartX = touch.clientX;
      swipeStartY = touch.clientY;
      swipeTriggered = false;
    };

    const onTouchMove = (e) => {
      if (swipeStartX === null || swipeTriggered) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dxSwipe = touch.clientX - swipeStartX;
      const dySwipe = touch.clientY - swipeStartY;
      if (Math.abs(dxSwipe) > 32 && Math.abs(dxSwipe) > Math.abs(dySwipe) * 1.25) {
        swipeTriggered = true;
        handleSteer(dxSwipe < 0 ? -1 : 1);
      }
    };

    const onTouchEnd = () => {
      swipeStartX = null;
      swipeStartY = null;
      swipeTriggered = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });

    // --- Main Animation Loop ---
    let lastTime = performance.now();

    const animate = (now) => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
      lastTime = now;

      if (!isGameOver) {
        baseSpeed = Math.min(MAX_SPEED - 16, baseSpeed + dt * 0.55);

        const boosting = inputRef.current.up;
        const braking = inputRef.current.down;

        if (boosting) {
          speed = Math.min(MAX_SPEED, speed + dt * 42);
        } else if (braking) {
          speed = Math.max(MIN_SPEED, speed - dt * 48);
        } else {
          speed += (baseSpeed - speed) * Math.min(1, dt * 1.65);
        }

        // Update procedural car engine / gear / wind / brake audio
        sound.update({
          speed,
          minSpeed: MIN_SPEED,
          maxSpeed: MAX_SPEED,
          boosting,
          braking,
          active: true,
        });

        const targetX = LANES[currentLane];
        const dx = targetX - playerX;
        playerX += dx * Math.min(1, dt * 11.5);
        player.position.x = playerX;
        player.rotation.y = -dx * 0.085;
        player.rotation.z = dx * 0.042;
        player.rotation.x = boosting ? -0.018 : braking ? 0.028 : 0;

        const speedNorm = Math.max(
          0,
          (speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)
        );
        player.position.y = Math.sin(now * 0.024) * 0.014 * speedNorm;

        const playerWheelSpin = (speed / 0.4) * dt;
        for (const w of playerCar.wheels) {
          w.rotation.x -= playerWheelSpin;
        }
        const steerAngle = Math.max(-0.34, Math.min(0.34, -dx * 0.14));
        for (const hub of playerCar.frontPivots) {
          hub.rotation.order = 'YXZ';
          hub.rotation.y = steerAngle;
        }

        const brakeIntensity = braking ? 5.2 : 1.9;
        playerCar.tailBarMat.emissiveIntensity +=
          (brakeIntensity - playerCar.tailBarMat.emissiveIntensity) *
          Math.min(1, dt * 14);
        for (const spr of playerCar.brakeGlowSprites) {
          spr.material.opacity = braking ? 0.95 : 0.45;
          const s = braking ? 1.35 : 0.88;
          spr.scale.set(s, s * 0.56, 1);
        }

        for (const flame of playerCar.exhaustFlames) {
          const targetOp = boosting ? 0.72 + Math.random() * 0.28 : 0;
          flame.material.opacity +=
            (targetOp - flame.material.opacity) * Math.min(1, dt * 18);
          if (boosting) {
            const flick = 0.85 + Math.random() * 0.75;
            flame.scale.set(1, 1, flick);
            flame.material.color.setHex(
              Math.random() > 0.35 ? 0x38bdf8 : 0xe0f2fe
            );
          }
        }

        const targetFov = camBase.fov + speedNorm * 13 + (boosting ? 2.5 : 0);
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();

        const camShakeX = (Math.random() - 0.5) * 0.032 * speedNorm * speedNorm;
        const camShakeY = (Math.random() - 0.5) * 0.025 * speedNorm * speedNorm;
        const targetCamX = playerX * (camBase.aspect < 1 ? 0.58 : 0.74) + camShakeX;
        camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 7);
        camera.position.y = camBase.camY - speedNorm * 0.18 + camShakeY;
        camera.position.z = camBase.camZ + (boosting ? 0.32 : braking ? -0.32 : 0);
        camera.lookAt(playerX * (camBase.aspect < 1 ? 0.42 : 0.54), camBase.lookY, camBase.lookZ);

        env.asphaltMap.offset.y += speed * dt * 0.06;
        env.asphaltBump.offset.y += speed * dt * 0.06;
        env.grassTex.offset.y += speed * dt * 0.043;
        env.curbTex.offset.y += speed * dt * 0.174;

        for (const dash of env.laneDashes) {
          dash.position.z += speed * dt;
          if (dash.position.z > 24) dash.position.z -= env.dashTotalSpan;
        }
        for (const stud of env.roadStuds) {
          stud.position.z += speed * dt;
          if (stud.position.z > 24) stud.position.z -= env.dashTotalSpan;
        }
        for (const post of env.railPosts) {
          post.position.z += speed * dt;
          if (post.position.z > 24) post.position.z -= 36 * 8;
        }
        for (const pole of env.poles) {
          pole.position.z += speed * dt;
          if (pole.position.z > 26) pole.position.z -= env.poleSpan;
        }
        for (const gantry of env.gantries) {
          gantry.position.z += speed * dt;
          if (gantry.position.z > 28) gantry.position.z -= 290;
        }
        for (const tree of env.trees) {
          tree.position.z += speed * dt;
          if (tree.position.z > 24) {
            tree.position.z -= env.treeTotalSpan;
            const side = tree.position.x < 0 ? -1 : 1;
            tree.position.x =
              side * (ROAD_WIDTH / 2 + 5.8 + Math.random() * 18);
          }
        }
        for (const hill of env.hills) {
          hill.position.z += speed * dt * 0.16;
          if (hill.position.z > 45) hill.position.z -= 300;
        }
        for (const cloud of env.clouds) {
          cloud.position.z += speed * dt * 0.04;
          if (cloud.position.z > 40) cloud.position.z -= 260;
        }

        const streakTarget = speedNorm > 0.42 ? (speedNorm - 0.42) * 0.62 : 0;
        streakMat.opacity += (streakTarget - streakMat.opacity) * Math.min(1, dt * 6);
        for (const s of speedLines) {
          s.position.z += speed * dt * 1.45;
          if (s.position.z > 14) {
            s.position.z = -55 - Math.random() * 20;
          }
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnEnemies();
          spawnTimer = Math.max(
            0.72,
            1.78 - (baseSpeed - BASE_START_SPEED) * 0.02
          );
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          const prevZ = e.mesh.position.z;
          e.mesh.position.z += (speed - e.speed) * dt;

          // Trigger stereo Doppler whoosh right as we overtake the traffic car
          if (!e.passed && prevZ < -1.5 && e.mesh.position.z >= -1.5) {
            e.passed = true;
            sound.playPassBy(e.mesh.position.x - player.position.x, speed - e.speed);
          }

          const eSpin = (e.speed / e.wheelRadius) * dt;
          for (const w of e.wheels) {
            w.rotation.x -= eSpin;
          }

          const hitX = Math.abs(e.mesh.position.x - player.position.x) < 1.62;
          const hitZ = Math.abs(e.mesh.position.z - player.position.z) < 3.85;
          if (hitX && hitZ) {
            isGameOver = true;
            shakeTime = 0.55;
            streakMat.opacity = 0;
            sound.update({
              speed: 0,
              minSpeed: MIN_SPEED,
              maxSpeed: MAX_SPEED,
              boosting: false,
              braking: false,
              active: false,
            });
            sound.playCrash();
            spawnCrashBurst(player.position.x, player.position.z);

            const final = Math.floor(currentScore);
            const prevBest = readBest();
            if (final > prevBest) {
              saveBest(final);
              setBestScore(final);
              setIsNewBest(true);
            } else {
              setIsNewBest(false);
            }
            setScore(final);
            setDistanceM(Math.floor(totalDistance));
            setTopSpeedKmh(Math.round(maxRunSpeedKmh));
            setIsBoosting(false);
            setIsBraking(false);
            setGameOver(true);
            break;
          }

          if (e.mesh.position.z > 20) {
            scene.remove(e.mesh);
            enemies.splice(i, 1);
          }
        }

        const currentKmh = Math.round(speed * 2.5);
        if (currentKmh > maxRunSpeedKmh) maxRunSpeedKmh = currentKmh;
        totalDistance += speed * dt;
        currentScore += speed * dt * 0.45;

        if (now - lastUiUpdate > 60) {
          lastUiUpdate = now;
          setScore(Math.floor(currentScore));
          setDistanceM(Math.floor(totalDistance));
          setSpeedKmh(currentKmh);
          setIsBoosting(boosting);
          setIsBraking(braking);
        }
      } else {
        sound.update({
          speed: 0,
          minSpeed: MIN_SPEED,
          maxSpeed: MAX_SPEED,
          boosting: false,
          braking: false,
          active: false,
        });

        crashOrbitAngle += dt * 0.35;
        smokeTimer -= dt;
        if (smokeTimer <= 0) {
          spawnHoodSmoke(player.position.x, player.position.z);
          smokeTimer = 0.16;
        }

        const shake = shakeTime > 0 ? shakeTime * 0.55 : 0;
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

        const radius = 8.4;
        camera.position.x =
          player.position.x +
          Math.sin(crashOrbitAngle) * radius +
          (Math.random() - 0.5) * shake;
        camera.position.z =
          player.position.z +
          Math.cos(crashOrbitAngle) * radius +
          (Math.random() - 0.5) * shake;
        camera.position.y = 3.2 + (Math.random() - 0.5) * shake;
        camera.lookAt(player.position.x, 0.9, player.position.z);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const d = p.userData;
        d.life -= dt;
        if (d.life <= 0) {
          scene.remove(p);
          p.material.dispose();
          particles.splice(i, 1);
          continue;
        }

        p.position.x += d.vx * dt;
        p.position.y += d.vy * dt;
        p.position.z += d.vz * dt;

        if (d.type === 'spark') {
          d.vy -= 18 * dt;
          p.rotation.x += dt * 12;
          p.rotation.y += dt * 9;
          if (p.position.y < 0.08) {
            p.position.y = 0.08;
            d.vy *= -0.42;
            d.vx *= 0.72;
            d.vz *= 0.72;
          }
          p.material.opacity = Math.max(0, d.life / d.maxLife);
        } else {
          p.scale.multiplyScalar(1 + dt * 0.95);
          p.material.opacity = 0.42 * (d.life / d.maxLife);
        }
      }

      drawMiniMap(now);
      renderer.render(scene, camera);
    };

    resetGame();

    // Asynchronously load the real Ferrari 458 Italia GLB supercar model
    loadFerrariTemplate()
      .then((tpl) => {
        if (disposed) return;
        ferrariTemplate = tpl;

        // Swap player car seamlessly at its exact live position & rotation
        const prevPos = player.position.clone();
        const prevRot = player.rotation.clone();
        scene.remove(player);

        playerCar = createFerrariInstance({
          baseModel: tpl.baseModel,
          aoTex: tpl.aoTex,
          bodyColor: 0xd90429, // Iconic Ferrari Rosso Corsa
          isPlayer: true,
          rimColor: 0xe5e7eb,
        });
        player = playerCar.mesh;
        player.position.copy(prevPos);
        player.rotation.copy(prevRot);
        scene.add(player);

        // Upgrade all traffic cars already on the road to Ferrari 458 clones
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const pos = e.mesh.position.clone();
          scene.remove(e.mesh);
          const upgraded = createFerrariInstance({
            baseModel: tpl.baseModel,
            aoTex: tpl.aoTex,
            bodyColor: e.colorHex,
            isPlayer: false,
            rimColor: i % 2 === 0 ? 0xe2e8f0 : 0x374151,
          });
          upgraded.mesh.position.copy(pos);
          scene.add(upgraded.mesh);
          enemies[i] = { ...e, ...upgraded };
        }
      })
      .catch(() => {
        // Keep procedural fallback car if GLB fails to load
      });

    frameId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      if (steerTimerRef.current) clearTimeout(steerTimerRef.current);
      cancelAnimationFrame(frameId);
      window.removeEventListener('pointerdown', unlockAudioOnce);
      window.removeEventListener('keydown', unlockAudioOnce);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      sound.dispose();
      soundRef.current = null;
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Intentionally mount the Three.js scene once; mute state syncs via its own effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const maxKmh = Math.round(MAX_SPEED * 2.5);
  const speedPct = Math.min(100, Math.round((speedKmh / maxKmh) * 100));
  const barColor =
    speedPct > 82 ? '#ef4444' : speedPct > 60 ? '#f59e0b' : '#38bdf8';
  const distanceLabel =
    distanceM >= 1000
      ? `${(distanceM / 1000).toFixed(2)} KM`
      : `${distanceM} M`;

  return (
    <div className="game-root">
      <div ref={mountRef} className="canvas-mount" />

      {/* Sleek Top-Left Glass HUD */}
      <div className="hud">
        <div className="hud-scores">
          <div className="hud-metric">
            <span className="hud-label">SCORE</span>
            <span className="hud-value">{score.toLocaleString()}</span>
          </div>
          <div className="hud-divider" />
          <div className="hud-metric">
            <span className="hud-label">BEST</span>
            <span className="hud-value best">{bestScore.toLocaleString()}</span>
          </div>
        </div>

        <div className="speed-block">
          <div className="speed-row">
            <span className="speed-num">{speedKmh}</span>
            <span className="speed-unit">KM/H</span>
            {isBoosting && <span className="badge boost">BOOST</span>}
            {isBraking && <span className="badge brake">BRAKE</span>}
          </div>
          <div className="rpm-track">
            <div
              className="rpm-fill"
              style={{ width: `${speedPct}%`, backgroundColor: barColor }}
            />
          </div>
        </div>
      </div>

      {/* Top-Right Keycap Hints & Sleek Mute Toggle */}
      <div className="top-right-bar">
        <div className="hint">
          <span className="hint-group">
            <kbd>←</kbd><kbd>→</kbd> <span>Steer</span>
          </span>
          <span className="hint-sep" />
          <span className="hint-group">
            <kbd>↑</kbd><kbd>↓</kbd> <span>Speed</span>
          </span>
          <span className="hint-sep" />
          <span className="hint-group">
            <kbd>H</kbd> <span>Horn</span>
          </span>
        </div>
        <button
          type="button"
          className={`mute-btn ${muted ? 'is-muted' : ''}`}
          onClick={toggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
        >
          <span className={`audio-status-dot ${muted ? 'off' : 'on'}`} />
          {muted ? (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
          <span className="mute-label">{muted ? 'MUTED' : 'AUDIO'}</span>
        </button>
      </div>

      {/* Bottom-Left Modern Perspective Telemetry Radar */}
      <div className="radar-widget">
        <canvas
          ref={mapCanvasRef}
          className="radar-canvas"
        />
        <div className="radar-dist-pill">
          <span className="radar-live-dot" />
          <span className="dist-val">{distanceLabel}</span>
        </div>
      </div>

      {/* Modern Motorsport Telemetry Crash Modal */}
      {gameOver && (
        <div className="game-over">
          <div className="crash-card">
            <div className="crash-accent-bar" />
            <div className="crash-header">
              <div className="crash-icon-ring">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <div className="crash-titles">
                <span className="crash-kicker">TELEMETRY REPORT</span>
                <h1>CRASHED</h1>
              </div>
              {isNewBest && <span className="new-best-pill">★ NEW BEST</span>}
            </div>

            <div className="telemetry-grid">
              <div className="telemetry-tile primary">
                <span className="stat-label">FINAL SCORE</span>
                <span className="stat-val cyan">{score.toLocaleString()}</span>
              </div>
              <div className="telemetry-tile">
                <span className="stat-label">BEST RECORD</span>
                <span className="stat-val gold">{bestScore.toLocaleString()}</span>
              </div>
              <div className="telemetry-tile">
                <span className="stat-label">DISTANCE</span>
                <span className="stat-val">{distanceLabel}</span>
              </div>
              <div className="telemetry-tile">
                <span className="stat-label">TOP SPEED</span>
                <span className="stat-val">{topSpeedKmh} <small>KM/H</small></span>
              </div>
            </div>

            <button className="restart-btn" onClick={handleRestart}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>RACE AGAIN</span>
            </button>
            <div className="restart-hint">
              <kbd>SPACE</kbd> <kbd>ENTER</kbd> or <kbd>R</kbd> to restart
            </div>
          </div>
        </div>
      )}

      {/* Modern Cockpit Navigation Arrows & Racing Pedals */}
      <div className="touch-controls">
        <div className="steer-cluster">
          <button
            type="button"
            className={`steer-pad ${activeSteer === 'left' ? 'is-active' : ''}`}
            aria-label="Move Left"
            onPointerDown={(e) => {
              e.preventDefault();
              handleSteer(-1);
            }}
          >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span className="pad-key">A</span>
          </button>
          <button
            type="button"
            className={`steer-pad ${activeSteer === 'right' ? 'is-active' : ''}`}
            aria-label="Move Right"
            onPointerDown={(e) => {
              e.preventDefault();
              handleSteer(1);
            }}
          >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
            <span className="pad-key">D</span>
          </button>
        </div>

        <div className="pedal-cluster">
          <button
            type="button"
            className={`pedal-btn gas ${isBoosting ? 'is-active' : ''}`}
            aria-label="Speed Up"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setThrottle('up', true);
            }}
            onPointerUp={() => setThrottle('up', false)}
            onPointerLeave={() => setThrottle('up', false)}
            onPointerCancel={() => setThrottle('up', false)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="18 15 12 9 6 15" />
            </svg>
            <span className="pedal-label">GAS</span>
          </button>
          <button
            type="button"
            className={`pedal-btn brake ${isBraking ? 'is-active' : ''}`}
            aria-label="Slow Down"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setThrottle('down', true);
            }}
            onPointerUp={() => setThrottle('down', false)}
            onPointerLeave={() => setThrottle('down', false)}
            onPointerCancel={() => setThrottle('down', false)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
            <span className="pedal-label">BRAKE</span>
          </button>
        </div>
      </div>
    </div>
  );
}
