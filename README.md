# Hexic 2 for the web

Tools that turn your own copy of Hexic 2 (Xbox 360, XBLA) into one HTML file that runs in a browser.

This is a port, not a remake. The original PowerPC game code is recompiled to WebAssembly, and this repo supplies what the console did around it: system calls, graphics, sound, input and online play.

**Keep this repo private.** It holds the finished game (`Hexic 2.html`) and the original game files, art, sound and music, which belong to their owners. To play, download `Hexic 2.html` and open it in a browser.

## What the port adds

- Mouse, keyboard, controller and touch
- Online Battle: play a stranger, play a friend with a room code, or play Ranked
- Local Battle on one keyboard
- Online leaderboard
- Player photo card, save files, picture settings, your own songs
- Debug menu: type `mym` in the game

Online Battle connects the two players directly. Each player can see the other's IP address. There is no relay server, so some strict networks may not connect. It has been tested with two copies on one PC, not yet between two homes.

## Files

| Path | What it is |
| --- | --- |
| `port/recomp.js`, `funcs.js`, `dec.js` | PowerPC to WebAssembly recompiler |
| `port/kernel.js` | Xbox 360 system calls |
| `port/cp.js`, `gl.js`, `shader.js` | Graphics: command reader, WebGL2, shader translator |
| `port/xma.js`, `host.js` | Sound, timing, input |
| `port/net.js`, `lb.js` | Online matches and leaderboard |
| `port/link.js` | Reads the running game's memory, for the mouse and debug menu |
| `port/app.js`, `app.html`, `shell.html` | The page around the game |
| `port/pack.js`, `build.js` | Pack the data and write the HTML file |
| `port/cdp.js`, `t.js`, `*.inc` | Test helpers (headless Edge) |
| `tools/`, `re/` | Scripts that read the game's file formats |
| `hexic2_leaderboard.sql` | Leaderboard tables and functions for Supabase |

## Building

All inputs are included, so with Node.js you can rebuild the game from the repo folder:

```
node port/recomp.js port/game.wasm
node port/pack.js
node port/build.js hexic2.html
```

Only run the first two again if you change the recompiler or the game data. The addresses in the code are for the base game, without a title update.

To use your own leaderboard, run `hexic2_leaderboard.sql` in a Supabase project, then change `SB` and `SBKEY` in `port/app.js`. Only use the publishable key there, never a secret key.

## Credits

Port by mym. Hexic 2 was made by Carbonated Games and published by Microsoft. This project is not connected to them.

[hexic2-nx](https://github.com/ChanseyIsTheBest/hexic2-nx) by ChanseyIsTheBest was a reference.
