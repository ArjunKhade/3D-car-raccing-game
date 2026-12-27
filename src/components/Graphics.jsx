const paths = {
  audio: 'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 4q8 8 0 16',
  mute: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5',
  controls: 'M7 6h10q3 0 4 5l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-5 4-5 M5.5 10.5h4m-2-2v4 M15 11.5h.2m2-2h.2',
  trophy: 'M7 3h10v6q0 6-5 6T7 9z M7 5H3q0 7 5 7m9-7h4q0 7-5 7 M12 15v5m-4 1h8',
  next: 'm6 5 6 7-6 7m8-14 6 7-6 7',
  endless: 'M12 12C8 5 2 6 2 12s6 7 10 0 10-6 10 0-6 7-10 0z',
  pause: 'M8 5v14m8-14v14',
  close: 'M5 5l14 14m0-14L5 19',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8z',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  pin: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
export function Icon({ name }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={name === 'bolt' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth={['next', 'pause'].includes(name) ? 3.3 : 2.1} strokeLinejoin="round" strokeLinecap="round">
    <path d={paths[name]} />
  </svg>;
}

export function Flag() {
  return <svg viewBox="0 0 30 23" aria-hidden="true" fill="currentColor">
    <path transform="translate(6 1) skewX(-15)" d="M0 0h5v5H0zm10 0h5v5h-5zm10 0h5v5h-5zM5 5h5v5H5zm10 0h5v5h-5zM0 10h5v5H0zm10 0h5v5h-5zm10 0h5v5h-5zM5 15h5v5H5zm10 0h5v5h-5z"/>
  </svg>;
}

export function Wordmark() {
  return <h1 className="wordmark">
    <svg viewBox="0 0 465 212" role="img" aria-label="Apex Rush" fillRule="evenodd">
      <defs>
        <linearGradient id="gold" x2="0" y2="1">
          <stop stopColor="#ffed39"/><stop offset="1" stopColor="#ffcb08"/>
        </linearGradient>
      </defs>
      <g transform="translate(57 2) skewX(-15)">
        <g fill="#fff">
          <path d="M-9 100 24 0H88l13 100H65l-1-17H34l-5 17zm50-40h21l-3-37h-7z"/>
          <path d="M106 100V0h84l13 14v45l-14 14h-49v27zm34-52h27l3-3V28l-3-3h-27z"/>
          <path d="M210 0h91l-1 25h-56v12h51v24h-51v14h57v25h-91z"/>
          <path d="M302 0h40l15 28 15-28h38l-33 49 34 51h-41l-15-29-16 29h-39l35-51z"/>
        </g>
        <g fill="url(#gold)" transform="translate(0 108)">
          <path d="M0 100V0h84l13 14v39L83 66l18 34H62L49 70H34v30zm34-54h26l4-4V28l-4-3H34z"/>
          <path d="M104 0h34v70l4 4h20l4-4V0h34v84l-16 16h-65l-15-16z"/>
          <path d="M208 100V74h60v-9l-49-9-11-11V14l14-14h79v26h-59v9l48 8 12 12v31l-14 14z"/>
          <path d="M310 0h34v36h29V0h34v100h-34V64h-29v36h-34z"/>
        </g>
      </g>
    </svg>
  </h1>;
}