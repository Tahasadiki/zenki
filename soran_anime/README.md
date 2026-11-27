# SŌRAN (双嵐) — anime duel, made with free local tools

`soran.mp4` — 62 s, 1920×800 (2.39:1), 24 fps, stereo.

Pipeline (CPU only, no paid services):
1. Key drawings: Animagine XL 4.0 (open SDXL anime model) via diffusers, bf16 on CPU (`gen.py`, `shots.py`, `jobs*.json`).
   Boil variants: low-strength img2img redraws of each action drawing, cycled on screen.
2. 2.5D camera: Depth Anything V2 Small depth maps drive parallax/dolly over each drawing (`comp.py`).
3. Anime FX: speed lines, streaks, sparks, lightning, embers, petals, shockwaves, heat haze, impact frames (`comp.py`).
4. Edit, titles, name cards and per-shot direction (`film.py`).
5. Score and sound design synthesized with numpy (`audio.py`).

Rebuild: `python gen.py jobs1.json && python film.py --out soran.mp4` (needs the model weights; see gen.py).
