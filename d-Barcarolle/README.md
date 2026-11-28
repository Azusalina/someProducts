# Barcarolle Coda Studio (d-Barcarolle)

## What is it?

A practice page for the coda of Chopin's Barcarolle Op. 60 (mm. 84–116). A falling-notes waterfall and an overhead view of the keyboard with two realistic virtual hands show which finger plays every note, on which key, while a bilingual (中/EN) rail explains the harmony, reading, technique and memorisation of each bar. A 12-minute lesson video walks through the passage with the same hands. Fingering, transcription method, file inventory and sources are in [description.md](description.md).

## How to use

**Open:** https://azusalina.github.io/someProducts/Barcarolle/ on a computer, iPad or iPhone (portrait or landscape). The virtual hands need WebGL2 (Safari 15+, Chrome, Edge, Firefox). Locally: `python3 -m http.server 4320 --directory site` and open <http://localhost:4320>.

**Controls**
- **▶ / Space:** play or pause (the first tap also starts the audio on iOS). **⏮ ⏭ / ← →:** previous or next bar; the slider scrubs.
- **手 Hands panel:** the keyboard seen from above. Filled number badges sit on the keys being pressed, outlined ones on the keys a finger is about to play (1 thumb … 5 little finger). When the hands are far apart the panel splits into a left-hand and a right-hand view; **− / +** zooms.
- **右 RH / 左 LH:** 彈 plays a hand, 靜音 shows it silently so you can play it yourself, 隱藏 hides it.
- **速度** tempo 25–120 %, **循環** loop the bar or the section, **節拍器** metronome, **音名** note names, **指法** finger numbers on the falling notes, **手 Hands** show or hide the 3D panel.
- **Left rail (below the player on phones):** click a bar number to jump; **小節 Bar** lists every onset as `note + finger`, with harmony, theory, reading, technique and memory notes. **結構 Map**, **識譜 Read** and **背譜 Memory** are the section map, reading guide and a seven-step memory plan.
- **影片教學 Video:** the lesson video with chapters; click a bar to jump inside the video.
- **中/EN · 中 · EN:** language of the notes.

The page has no settings to install or remove; the language, hand modes and memory checklist are kept in the browser's local storage.
