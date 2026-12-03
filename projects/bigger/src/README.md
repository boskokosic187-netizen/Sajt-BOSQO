# BIGGER. — engine source

The code that renders the 30-second animated short **BIGGER.** (self-initiated, 2026).
Film and case: https://bosko.trif.rs/#bigger · live page: https://bosko.trif.rs/projects/bigger/live/

One SVG engine draws the film, the loops, the boards and the live page.

| File | What it does |
|---|---|
| `bigger.js` | The rig: the pigeon and the designer built in SVG as nested groups with pivots, one line weight, easing and damped springs. |
| `scene.js` | The acting: `renderFilm(S, t)` poses every part from a deterministic time `t` (keyframes with easing for acting, springs for overlap, beak and lips from the voice data, cameras per format). `renderLoop` runs the same on a periodic clock for seamless loops. |
| `film.html` | Film page: loads `timeline.json` and `brand.json`, sets the format (`?fmt=16x9` or `9x16`) and exposes `render(t)`. |
| `timeline.json` | The film's one timeline: 12 voice lines placed on film time, pigeon beak openness per 1/25 s from loudness, designer visemes per word, beats, sound effects, music cues. |
| `brand.json` | Palette and type. |
| `audio/timeline.py` | Builds `timeline.json` from the voice recordings (cuts at silences, checks against word timings, writes mouth data). |
| `audio/mix.py` | Original score synthesised in NumPy (100 BPM bossa, a semitone up on every "bigger"), effects and voices, mixed to −14 LUFS / −1 dBTP. |
| `cdp.mjs` | Headless Chrome over the DevTools protocol, no libraries: a small static server, page control, PNG capture, and `filmPar`, which renders frames in parallel workers and pipes them in order into ffmpeg. |
| `render_film.mjs` | `node render_film.mjs 16x9|9x16 [crf]` → H.264 master with the mix, 1920×1080 or 1080×1920, 25 fps. |

Voice recordings, fonts and the project's local paths are not included.
