# Sōran (双嵐) — a real-time anime short in three.js

A 60-second sword duel between two original characters, Hayate (疾風, lightning)
and Kurenai (紅, fire), on a flooded shrine at dusk. Everything is procedural:
character models, hair, cloth, faces/eyes (shader-drawn), mirror water, sky and
storm, particles, lightning, camera direction, post-processing and the synthesized score.

- `src/*.js` — engine sources (core/IK, characters, animation, world, FX, camera/post, audio, main)
- `shell.html` — page shell and UI
- `build.py` — bundles everything into `index.html`

Open `index.html` in a browser (needs network for three.js from jsDelivr).
The film is a pure function of time, so the scrubber and `?t=SECONDS` work.
