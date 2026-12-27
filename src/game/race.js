export const LENGTH = 5000;
export const LANE_WIDTH = 3.65;
export const TOP_SPEED = 91;
export const COLORS = [0xffb400, 0x13aaff, 0xf8fafc, 0x74dd36, 0x9553f5, 0xf56618, 0x627288];
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export function createRace(mode) {
  const cars = [];
  if (mode === 'sprint') {
    // A rolling start. Quicker drivers start farther ahead in each outside lane.
    for (const [i, lane] of [-1, 1, 0, -1, 1].entries()) {
      cars.push({
        lane, x: lane * LANE_WIDTH, distance: 9 + i * 9,
        speed: 32, pace: [58, 61, 64, 67, 70][i], paint: i, rival: true,
      });
    }
  }
  return {
    mode, cars, time: 0, speed: 32, top: 32, distance: 0, score: 0, lane: 0, x: 0,
    rank: cars.length + 1, boost: 1, boosting: false, empty: false,
    impact: 0, result: null, message: '', flash: 0, passes: 0,
    nextWave: mode === 'sprint' ? 420 : 88, wave: 0,
  };
}

export function steer(race, direction) {
  race.lane = clamp(race.lane + direction, -1, 1);
}

// Space waves by distance relative to traffic, so braking can't pile cars up.
function addTraffic(race) {
  const sprint = race.mode === 'sprint';
  const leader = race.cars.reduce((d, car) => car.rival ? Math.max(d, car.distance) : d, race.distance);
  const relative = (sprint ? Math.min(LENGTH, leader) : leader) - race.time * 22;
  while (relative + 265 >= race.nextWave) {
    const n = race.wave++;
    const lane = Math.floor(Math.random() * 3) - 1;
    const double = !sprint && n > 2 && Math.random() < .37;
    for (let i = 0; i <= Number(double); i++) {
      const slot = i ? (lane === 1 ? -1 : lane + 1) : lane;
      race.cars.push({
        lane: slot, x: slot * LANE_WIDTH, distance: race.nextWave + race.time * 22,
        speed: 22, paint: (n + i + 2) % COLORS.length,
      });
    }
    race.nextWave += sprint ? 145 + Math.random() * 70 : Math.max(60, 98 - n) + Math.random() * 25;
  }
}

function driveRival(car, race, dt) {
  const gap = other => other.distance - car.distance;
  const blocks = other => Math.abs(other.x - car.x) < 1.95 && gap(other) > 0 && gap(other) < 62;
  let ahead = blocks(race) ? race : null;
  for (const other of race.cars) {
    if (blocks(other) && (!ahead || gap(other) < gap(ahead))) ahead = other;
  }
  let target = car.pace + 3 * Math.sin(race.time * .5 + car.paint);
  if (ahead && ahead.speed < target) {
    const lane = [-1, 0, 1].find(l => Math.abs(l - car.lane) === 1 &&
      !race.cars.some(o => (o.lane === l || Math.abs(o.x - l * LANE_WIDTH) < 2) && gap(o) > -16 && gap(o) < 60) &&
      !(race.lane === l && Math.abs(gap(race)) < 18));
    if (lane !== undefined && Math.abs(car.x - car.lane * LANE_WIDTH) < .2) car.lane = lane;
    else if (gap(ahead) < 36) target = ahead.speed;
    if (gap(ahead) < 5.2) car.speed = Math.min(car.speed, ahead.speed);
  }
  car.x += clamp(car.lane * LANE_WIDTH - car.x, -dt * 7, dt * 7);
  car.speed += clamp(target - car.speed, -dt * 45, dt * 8);
  car.distance += dt * car.speed;
}

export function advance(race, input, dt, sound) {
  if (race.result) return;
  const sprint = race.mode === 'sprint';
  race.time += dt;
  race.impact = Math.max(0, race.impact - dt);
  race.flash = Math.max(0, race.flash - dt);
  if (!input.nitro || race.boost >= .32) race.empty = false;
  race.boosting = input.nitro && !input.brake && !race.empty && race.impact < .85;
  race.boost = clamp(race.boost + (race.boosting ? -.245 : .033) * dt, 0, 1);
  if (!race.boost) race.empty = true;
  const cruise = sprint ? 45 : Math.min(66, 35 + race.time * .46);
  const target = input.brake ? 26 : race.boosting ? TOP_SPEED : input.gas ? 71 : cruise;
  race.speed += clamp(target - race.speed, -dt * (input.brake ? 34 : 9), dt * (race.boosting ? 25 : 10));
  race.top = Math.max(race.top, race.speed);
  race.x += clamp(race.lane * LANE_WIDTH - race.x, -dt * 11, dt * 11);
  const previous = race.distance;
  race.distance += race.speed * dt;
  race.score += race.speed * dt * .45;
  addTraffic(race);
  for (const car of race.cars) {
    if (car.rival) driveRival(car, race, dt);
    else car.distance += car.speed * dt;
    const gap = car.distance - race.distance;
    const dx = car.x - race.x;
    const contact = Math.abs(gap) < 4.45 && Math.abs(dx) < 1.87;
    if (contact && !race.impact && !car.hit && !car.passed) {
      sound.playCrash();
      car.hit = true;
      race.impact = 1.5;
      race.boosting = false;
      if (sprint) {
        race.speed = Math.max(25, race.speed * .52);
        race.message = 'Impact  /  Speed lost';
        race.impactX = race.x;
        race.flash = 1.2;
      } else {
        race.result = 'crash';
        break;
      }
    }
    if (contact && sprint) {
      // Keep cars separated even during the short impact cooldown.
      if (gap >= 2.4) {
        race.distance = Math.max(previous, car.distance - 4.45);
        race.speed = Math.min(race.speed, car.speed);
        if (race.impact < .4) {
          race.message = 'Change lanes to pass';
          race.flash = .5;
        }
      } else if (gap < -2.4 && car.rival) {
        car.speed = Math.min(car.speed, race.speed);
      } else {
        const push = dx > 0 ? -1 : 1;
        race.lane = clamp(car.lane + push, -1, 1);
        race.x = clamp(car.x + 1.87 * push, -LANE_WIDTH, LANE_WIDTH);
      }
    }
    if (gap < -4.45 && !car.passed) {
      car.passed = true;
      if (!car.hit) {
        race.passes++;
        sound.playPassBy(dx, race.speed - car.speed);
        race.score += 50;
        if (Math.abs(dx) < 4.3 && race.speed > 50) {
          race.boost = Math.min(1, race.boost + .12);
          if (!race.impact) {
            race.message = 'Clean pass  +12% nitro';
            race.flash = .85;
          }
        }
      }
    }
    if (gap > 6 && car.rival) car.passed = car.hit = false;
  }
  race.cars = race.cars.filter(car => car.rival || car.distance > race.distance - 18);
  race.rank = 1 + race.cars.filter(car => car.rival && car.distance > race.distance).length;
  if (sprint && race.distance >= LENGTH) {
    race.time -= (race.distance - LENGTH) / race.speed;
    race.distance = LENGTH;
    race.result = 'finish';
  }
}