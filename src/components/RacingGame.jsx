import { useEffect, useRef, useState } from 'react';
import { connect, read } from '../game/session';
import { LENGTH } from '../game/race';
import { Flag, Icon, Wordmark } from './Graphics';

function Circle({ name, label, onClick }) {
  return <button className="round" title={label} aria-label={label} onClick={onClick}><Icon name={name}/></button>;
}

function timeLabel(seconds) {
  const cs = Math.floor(seconds * 100);
  const pad = n => String(n).padStart(2, '0');
  return pad(Math.floor(cs / 6000)) + ':' + pad(Math.floor(cs / 100) % 60) + '.' + pad(cs % 100);
}

function Controls({ all = false }) {
  const rows = [['Steer', '←', '→'], ['Accelerate', '↑'], ['Brake', '↓'], ['Nitro', 'Space']];
  if (all) rows.push(['Pause', 'Esc'], ['Horn', 'H'], ['Sound', 'M']);
  return <div className="keys">
    {rows.map(([label, ...keys]) => <span key={label}>{keys.map(key =>
      <kbd key={key}>{key}</kbd>)}<b>{label}</b></span>)}
  </div>;
}

function Touch({ action }) {
  function button(key, icon) {
    return <button aria-label={key} className={key}
      onPointerDown={e => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        action(key);
      }}
      onLostPointerCapture={() => action(key, false)}
      onContextMenu={e => e.preventDefault()}>
      {icon ? <Icon name={icon} /> : key}
    </button>;
  }
  return <div className="touch">
    {button('left','left')}{button('right','right')}
    {button('nitro','bolt')}{button('brake')}{button('gas')}
  </div>;
}

function HUD({ race, countdown, action, radar }) {
  const sprint = race.mode === 'sprint';
  return <div className={'hud' + (race.boosting ? ' boosted' : '')}>
    <div className="standing">
      <small>{sprint ? 'Position' : 'Score'}</small>
      {sprint ? <strong>{race.rank}<em> / 6</em></strong> : <strong>{Math.floor(race.score)}</strong>}
    </div>
    <div className="progress">
      <div><b>{timeLabel(race.time)}</b><span>{(race.distance / 1000).toFixed(2)} {sprint && '/ 5.00'} km</span></div>
      {sprint && <div className="track"><i style={{ width: race.distance / LENGTH * 100 + '%' }} /></div>}
    </div>
    <div className="radar"><canvas ref={radar}/></div>
    <div className="speed">
      <strong>{Math.round(race.speed * 3.6)}</strong> km/h
      <div className="nitro-bar"><Icon name="bolt" />
        <div className="track"><i style={{ width: race.boost * 100 + '%' }} /></div>
      </div>
    </div>
    {countdown || race.time < .75 ? <div className="count" key={countdown}>{countdown || 'GO!'}</div>
      : race.flash > 0 && <div className="message">{race.message}</div>}
    <Touch action={action} />
  </div>;
}

export default function RacingGame() {
  const mount = useRef(null);
  const radar = useRef(null);
  const session = useRef(null);
  const [{ phase, muted, race, countdown, record }, update] = useState(() => ({
    phase: 'home', muted: read('mute') === 'true',
  }));
  const [full, setFull] = useState(false);
  const action = (...args) => session.current?.action(...args);
  useEffect(() => {
    session.current = connect(mount.current, radar, update);
    const changed = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      session.current.dispose();
    };
  }, []);

  const home = phase === 'home';
  const help = phase === 'help';
  const driving = phase === 'drive';
  const paused = phase === 'pause';
  const result = phase === 'result';
  const sprint = race?.mode === 'sprint';
  const best = home ? Number(read('sprint')) : 0;
  const toggleFull = () => full ? document.exitFullscreen() : document.documentElement.requestFullscreen();

  return <main className={'game ' + phase}>
    <div ref={mount} className="world"/>
    {(home || help || phase === 'loading' || phase === 'error') && <div className="cover" />}
    {home && <>
      <div className="course"><Flag/> Sunset Coast <i/> <span>5 km sprint</span></div>
      <section className="start">
        <Wordmark/>
        <button className="primary" onClick={() => action('sprint')}>
          <span>Start Race</span><Icon name="next"/>
        </button>
        <button className="secondary endless" onClick={() => action('endless')}>
          <Icon name="endless"/>Endless Mode
        </button>
      </section>
      <footer>
        <Controls/>
        <div className="best"><Icon name="trophy"/><div><small>Best time</small>
          <b>{best ? timeLabel(best) : '--:--.--'}</b></div>
        </div>
      </footer>
    </>}
    {(home || driving || paused) && <nav>
      {home && <Circle name="controls" label="Controls" onClick={() => action('help')}/>}
      <Circle name={muted ? 'mute' : 'audio'} label={muted ? 'Unmute (M)' : 'Mute (M)'} onClick={() => action('mute')}/>
      {!driving && document.fullscreenEnabled && <Circle name={full ? 'shrink' : 'expand'} label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFull}/>}
      {driving && <Circle name="pause" label="Pause (Esc)" onClick={() => action('pause')}/>}
    </nav>}
    {driving && <HUD race={race} countdown={countdown} action={action} radar={radar}/>}
    {!home && !driving && <div className="overlay">
      <section className="panel">
        {help && <>
          <h2>Controls</h2>
          <p>Beat five rivals to the finish. Tap left or right to change lanes and hold accelerate to chase the lead. Clean passes refill nitro.</p>
          <Controls all/>
          <p>Use the arrow keys or WASD. On touchscreens, swipe to steer or use the on-screen buttons. In Endless Mode, one crash ends your run.</p>
          <button className="primary" onClick={() => action('home')}>Back</button>
        </>}
        {phase === 'loading' && <h2 role="status">Loading track…</h2>}
        {phase === 'error' && <>
          <h2>Track unavailable</h2>
          <p>Check that WebGL 2 is enabled and the game files are available.</p>
          <button className="primary" onClick={() => action('home')}>Back</button>
        </>}
        {(result || paused) && <>
          <small><Flag/> {sprint ? 'Sunset Coast' : 'Endless Mode'}</small>
          <h2>{paused ? 'Paused' : !sprint ? 'Crashed' : race.rank === 1 ? 'Victory!' : 'Race finished'}</h2>
          {record && <div className="record">New personal best</div>}
          <div className="stats">
            <div><small>{sprint ? 'Position' : 'Score'}</small>{sprint ? race.rank + ' / 6' : Math.floor(race.score)}</div>
            <div><small>{sprint ? 'Time' : 'Distance'}</small>{sprint ? timeLabel(race.time) : (race.distance / 1000).toFixed(2) + ' km'}</div>
            <div><small>{sprint ? 'Top speed' : 'Best score'}</small>{sprint ? Math.round(race.top * 3.6) + ' km/h' : Number(read('endless'))}</div>
          </div>
          {paused && <button className="primary" onClick={() => action('pause')}>Resume</button>}
          <button className={paused ? 'secondary' : 'primary'} onClick={() => action('restart')}>{paused ? 'Restart' : 'Race again'}</button>
          <button className="secondary" onClick={() => action('home')}>Main menu</button>
        </>}
      </section>
    </div>}
  </main>;
}