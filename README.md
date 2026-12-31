# Hexic 2 for the web

Hexic 2 (Xbox 360, XBLA) running in a web browser, from a single HTML file.

This is a port, not a remake. The original PowerPC game code is recompiled to WebAssembly, and this project supplies what the console did around it: system calls, graphics, sound, input and online play.

| Marathon | Online Battle |
| --- | --- |
| ![Marathon mode](docs/marathon.jpg) | ![Online Battle](docs/battle.jpg) |

## Features

- All the original modes: Marathon, Timed, Survival and Battle
- Mouse, keyboard, controller and touch
- Online Battle: play a stranger, play a friend with a room code, or play Ranked
- Local Battle on one keyboard
- Online leaderboard and achievements
- Player photo card, save files, picture settings, and your own songs
- A hidden debug menu

## Controls

| Action | Mouse | Keyboard | Xbox controller |
| --- | --- | --- | --- |
| Move | Point | Arrows or WASD | Left stick or D-pad |
| Turn right | Left click | Space or Enter | A |
| Turn left | Right click | Z or Q | X |
| Blow up a star | Hold left click | Hold B | Hold B |
| Pause | Pause button | Esc | Start |

You can change the keys and controller buttons in Extras, Settings, Buttons.

## Legal

You need your own copy of Hexic 2. Hexic 2 was made by Carbonated Games and published by Microsoft, and its code, art, sound and music belong to their owners. This is a fan project and is not connected to them.

## Building

You need Node.js and Python 3. The sound scripts use the `aud` module that comes with Blender. The addresses in the code are for the base game, without a title update.

These are working tools, not a one-click build. First, get these files ready from your own copy:

1. Unpack the XBLA package: `python tools/stfs.py <package> x`
2. Put the decrypted, decompressed game image at `re/hexic2.pe`.
3. In `re/`, run `python find.py`. It writes `pdata.json`.
4. Convert the music and sounds in `x/Media/Audio` to MP3 files in `aud/`, using `tools/conv.py` or `tools/full.py`.
5. Run `node port/pals.js`, and put the achievement list in `port/ach.json`.
6. Add your own music: `port/song.mp3`, and `0.mp3` to `7.mp3` in `hd/mus/`.

Then build:

```
node port/recomp.js port/game.wasm
node port/pack.js
node port/build.js hexic2.html
```

Open `hexic2.html` in a browser to play. It is developed and tested in Microsoft Edge.

### Your own leaderboard

Run `hexic2_leaderboard.sql` in a Supabase project, then change `SB` and `SBKEY` in `port/app.js`. Only use the publishable key there, never a secret key.

## How it works

| Path | What it does |
| --- | --- |
| `port/recomp.js`, `funcs.js`, `dec.js` | Recompiles PowerPC code to WebAssembly |
| `port/kernel.js` | Stands in for the Xbox 360 system |
| `port/cp.js`, `gl.js`, `shader.js` | Draws the graphics with WebGL2 and translates the shaders |
| `port/xma.js`, `host.js` | Sound, timing and input |
| `port/net.js`, `lb.js` | Online matches and leaderboard |
| `port/link.js` | Reads the running game's memory, for the mouse and debug menu |
| `port/app.js`, `app.html`, `shell.html` | The page around the game |
| `port/pack.js`, `build.js` | Packs the data and writes the HTML file |
| `tools/`, `re/` | Reads the game's file formats |

## Known limits

- Pages opened straight from Google Drive or Dropbox on a Chromebook get no browser storage. Saves then last only as long as the tab, so use Extras, Settings, Save file before closing it.
- If the game runs slowly, turn off Smooth edges in Extras, Settings, Picture.
- Online Battle connects the two players directly, so each can see the other's IP address.
- There is no relay server, so some strict networks may not connect.
- Online play has been tested with two copies on one PC, not yet between two homes.

## Credits

- Port by mym
- [hexic2-nx](https://github.com/ChanseyIsTheBest/hexic2-nx) by ChanseyIsTheBest was a reference
