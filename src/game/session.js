import { advance, createRace, LANE_WIDTH, steer, TOP_SPEED } from './race';
import { SoundEngine } from './soundEngine';
import { drawModernRadar } from './radarRenderer';

export const keys = {
  sprint: 'apex_rush_time_v1', endless: 'apex_rush_best_score_v1', mute: 'apex_rush_muted_v1',
};
export function read(key) {
  try { return localStorage.getItem(keys[key]); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(keys[key], value); } catch { /* Private browsing */ }
}

const actions = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'nitro',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Escape: 'pause', KeyP: 'pause', KeyH: 'horn', KeyM: 'mute', KeyR: 'restart',
};

export function connect(container, radar, publish) {
  const sound = new SoundEngine();
  sound.setMuted(read('mute') === 'true');
  let race, world, loading, frame, last, lastHUD, disposed = false;
  let phase = 'home', countdown = 0, record = false;
  const input = { gas: false, brake: false, nitro: false };

  function sync() {
    publish({ phase, muted: sound.muted, countdown: Math.ceil(countdown), race: { ...race }, record });
  }
  function stop(next) {
    cancelAnimationFrame(frame);
    input.gas = input.brake = input.nitro = false;
    phase = next;
    sound.update({ active: false });
    sync();
  }

  function tick(now) {
    let dt = Math.max(0, Math.min((now - last) / 1000, .12));
    last = now;
    if (countdown > 0) {
      countdown = Math.max(0, countdown - dt);
      dt = 0;
    } else {
      // Small steps keep collisions and acceleration consistent on slower devices.
      const steps = Math.ceil(dt * 90);
      for (let i = 0; i < steps; i++) advance(race, input, dt / steps, sound);
    }
    world.render(race, input, dt, countdown);
    sound.update({ speed: race.speed, minSpeed: 20, maxSpeed: TOP_SPEED,
      boosting: race.boosting, braking: input.brake, active: true });
    if (race.result) {
      const sprint = race.mode === 'sprint';
      const best = Number(read(race.mode));
      const value = sprint ? race.time : Math.floor(race.score);
      record = !best || (sprint ? value < best : value > best);
      if (record) save(race.mode, value);
      stop('result');
      return;
    }
    if (now - lastHUD > 40) {
      if (radar.current) drawModernRadar({
        canvas: radar.current, playerX: race.x, laneWidth: LANE_WIDTH, enemies: race.cars,
        totalDistance: race.distance, speedNorm: race.speed / TOP_SPEED, isGameOver: false, now,
      });
      lastHUD = now;
      sync();
    }
    frame = requestAnimationFrame(tick);
  }

  function run() {
    phase = 'drive';
    sound.unlock();
    last = performance.now();
    lastHUD = 0;
    sync();
    frame = requestAnimationFrame(tick);
  }

  async function start(mode) {
    stop('loading');
    sound.unlock();
    race = createRace(mode);
    countdown = 3;
    record = false;
    try {
      loading ??= import('./renderer').then(module => module.createWorld(container));
      world = await loading;
      if (disposed) { world.dispose(); return; }
      world.render(race, input, 0, countdown);
      if (document.hidden) stop('pause');
      else run();
    } catch (error) {
      console.error(error);
      loading = null;
      if (!disposed) stop('error');
    }
  }

  function action(key, held = true) {
    if (key in input) {
      input[key] = held && (phase === 'drive' || phase === 'loading');
      return;
    }
    if (!held) return;
    if (key === 'mute') {
      sound.setMuted(!sound.muted);
      save('mute', sound.muted);
      sync();
    } else if (key === 'home') stop('home');
    else if (key === 'help' && phase === 'home') stop('help');
    else if (key === 'pause') {
      if (phase === 'drive') stop('pause');
      else if (phase === 'pause') run();
      else if (phase === 'help') stop('home');
    } else if (key === 'restart' && ['result', 'pause'].includes(phase)) start(race.mode);
    else if (phase === 'home' && (key === 'sprint' || key === 'endless')) start(key);
    else if (phase === 'drive') {
      if (key === 'horn') sound.playHonk();
      if (key === 'left' || key === 'right') {
        const dir = key === 'left' ? -1 : 1;
        steer(race, dir);
        sound.playLaneShift(dir);
      }
    }
  }

  function keyboard(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    let key = actions[e.code];
    if ((e.code === 'Enter' || e.code === 'Space') && phase !== 'drive') {
      if (e.target.closest?.('button')) return;
      key = { home: 'sprint', pause: 'pause', result: 'restart', help: 'home' }[phase];
    }
    if (!key) return;
    e.preventDefault();
    if (!e.repeat) action(key, e.type === 'keydown');
  }
  const blur = () => {
    if (phase === 'drive') stop('pause');
    if (phase === 'loading') input.gas = input.brake = input.nitro = false;
  };
  let swipe = null;
  const down = e => { swipe = e.clientX; };
  const move = e => {
    if (swipe === null || Math.abs(swipe - e.clientX) < 32) return;
    action(swipe > e.clientX ? 'left' : 'right');
    swipe = null;
  };
  const release = () => { swipe = null; };
  window.addEventListener('keydown', keyboard);
  window.addEventListener('keyup', keyboard);
  window.addEventListener('blur', blur);
  container.addEventListener('pointerdown', down);
  container.addEventListener('pointermove', move);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  return {
    action,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('keyup', keyboard);
      window.removeEventListener('blur', blur);
      container.removeEventListener('pointerdown', down);
      container.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      sound.dispose();
      world?.dispose();
    },
  };
}