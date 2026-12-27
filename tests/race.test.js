import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, createRace, steer, LENGTH, LANE_WIDTH, TOP_SPEED } from '../src/game/race.js';

const sound = { playCrash() {}, playPassBy() {} };
const input = { gas: true, brake: false, nitro: false };
function simulate(race, seconds, controls = input) {
  for (let frame = 0; frame < seconds * 100; frame++) advance(race, controls, .01, sound);
}

test('a single tap switches lanes, constrained to the road', () => {
  const race = createRace('endless');
  steer(race, -1);
  steer(race, -1);
  simulate(race, .5);
  assert.equal(race.x, -LANE_WIDTH);
  steer(race, 1);
  simulate(race, .5);
  assert.equal(race.x, 0);
});

test('nitro reaches top speed, runs dry, and recovers', () => {
  const race = createRace('endless');
  race.nextWave = 10000;
  simulate(race, 5, { ...input, nitro: true });
  assert.equal(race.top, TOP_SPEED);
  assert.equal(race.boosting, false);
  const charge = race.boost;
  simulate(race, 1, { ...input, brake: true });
  assert.ok(race.speed < 71 && race.boost > charge);
});

test('endless crashes lock the score, while sprint collisions allow recovery', () => {
  for (const mode of ['endless', 'sprint']) {
    const race = createRace(mode);
    race.cars = [{ x: 0, distance: 6, speed: 22, lane: 0 }];
    simulate(race, .5);
    assert.ok(race.impact > 0);
    const score = race.score;
    steer(race, -1);
    simulate(race, 2);
    if (mode === 'endless') {
      assert.equal(race.result, 'crash');
      assert.equal(race.score, score);
    } else {
      assert.equal(race.result, null);
      assert.ok(race.distance > race.cars[0].distance);
    }
  }
});

test('only race entrants count towards rank and a completed sprint stops at 5 km', () => {
  const race = createRace('sprint');
  assert.equal(race.rank, 6);
  race.nextWave = 10000;
  race.distance = LENGTH - 1;
  race.cars[0].distance = LENGTH + 2;
  race.cars.push({ x: LANE_WIDTH, distance: LENGTH + 10, speed: 22, lane: 1 });
  simulate(race, 1);
  assert.equal(race.rank, 2);
  assert.equal(race.distance, LENGTH);
  assert.equal(race.result, 'finish');
  assert.ok(race.time > 0 && race.time < .04);
});

test('a complete sprint can be won by passing rivals with nitro', () => {
  const race = createRace('sprint');
  race.nextWave = 10000;
  for (let frame = 0; frame < 12000 && !race.result; frame++) {
    if (Math.abs(race.x - race.lane * LANE_WIDTH) < .01) {
      const space = lane => race.cars.filter(c => c.lane === lane && c.distance > race.distance - 6)
        .reduce((d, c) => Math.min(d, c.distance - race.distance), 200);
      if (space(race.lane) < 42) {
        const lane = [0, 1, -1].find(l => Math.abs(l - race.lane) === 1 && space(l) > 20);
        if (lane !== undefined) steer(race, lane - race.lane);
      }
    }
    advance(race, { ...input, nitro: true }, .01, sound);
  }
  assert.equal(race.result, 'finish');
  assert.equal(race.rank, 1);
});