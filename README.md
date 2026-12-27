# Apex Rush

A React and Three.js arcade racer. Double-click **Play Apex Rush.cmd** on Windows to start the local server and open the game. Close the server window when you are done. Node.js and a browser with WebGL 2 are required. Blender is only needed to edit or regenerate models.

## Racing

- **Sunset Coast** is a rolling 5 km sprint against five cars marked by gold chevrons. The other cars are traffic. Hold the accelerator, tap to change lanes and use nitro to pass. After a collision, change lanes to get back up to speed.
- **Endless Mode** awards points for distance and passes. A collision ends the run.
- Nitro refills over time. Pass in the next lane above 180 km/h for an extra 12%.
- The best time, best endless score and sound preference are saved separately in this browser for the current address.

| Action | Keyboard |
| --- | --- |
| Change lane | Left / Right or A / D |
| Accelerate | Up or W |
| Brake | Down or S |
| Nitro | Space |
| Pause or resume | Esc or P |
| Restart from pause or results | R |
| Toggle sound | M |
| Horn | H |

On touchscreens, tap the left and right arrows or swipe across the road. Hold Gas, Brake or the lightning bolt for nitro.

## Development

Run `npm ci` for a fresh installation, then `npm run dev`. Run `npm test`, `npm run lint` and `npm run build` to check the project. Serve the contents of `dist` at the web root for production.

- `src/game/race.js` implements driving, traffic and race rules.
- `src/game/session.js` handles input, the game loop, records and audio.
- `src/game/renderer.js` and `environment.js` draw the cars, effects and course.
- `art/Coast.blend` contains the editable palm and cliff meshes. The game loads exported GLBs from `public/models`.
- `art/build_assets.py` creates the scenery from scratch and derives a lighter rival model from the existing Ferrari GLB. Running it replaces Coast.blend, coast.glb and rival.glb. Save any manual Blender edits separately first.

Regenerate the models from PowerShell at the project root with Blender 5.3 installed on D drive.

```powershell
& D:\Blender\blender.exe --background --factory-startup --python-exit-code 1 --python art/build_assets.py
```

The cover, coastal sky and rock texture were generated for this project. The player car, ambient occlusion texture and sound samples came from the existing game.