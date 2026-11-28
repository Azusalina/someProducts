# Barcarolle Coda Studio — description

## What is published
`site/` is the prebuilt public copy produced by `make_html.py` in the source project (`~/Documents/others/barcarolle`, not part of this repository):

| Path | Content |
|---|---|
| `site/index.html` | The whole app in one file: note data, fingering, teaching text, the virtual-hands renderer (`hands.js`, inlined) and the page script. |
| `site/samples/*.mp3` | Salamander Grand Piano samples (CC-BY 3.0, Alexander Holm), every minor third from A0 to C8. |
| `site/video/barcarolle_coda_lesson_public.mp4` | 720p lesson video (≈12 min, H.264/AAC, chapters). |
| `site/video/barcarolle_coda_lesson.srt` | zh + en subtitles. |

The score used for the transcription is the ©2021 Eric Tran edition, a copyrighted edition. As with the Barcarolle in the Ballade IV site, its images stay on the developer's machine: the public page has no score strip, and the public video replaces the score panel with a live read-out of the current notes and their fingers. `tests/check_site.mjs` fails the Pages build if score data or score images ever appear in `site/`.

## How it works
- **Notes:** a hand transcription of every note of mm. 84–116 with a tempo map (rubato, fermatas, ritenuto, the cadenzas of mm. 110 and 115 timed from their position on the page). Trills are realised with the diatonic upper neighbour.
- **Fingering:** chosen for every note by a dynamic program over the onset events of each hand. Costs follow Parncutt et al. (1997) span tables (comfortable / practical stretches for each finger pair, widened for octave-chords), thumb-under and finger-over-thumb passing, thumb and fifth finger on black keys, legato breaks (same finger on a new key at speed), held notes that must keep their finger, hand-shift distance and preferred trill pairs. Editorial overrides: the m.84 trill in thirds (1-3 / 2-4) and the trills of mm.102 and 106 (2-3). The left hand is solved as a mirrored right hand.
- **Accuracy check:** `validate_hands.mjs` (source project) checks every key press of mm. 84–116: the assigned finger is the one pressing, its fingertip lies on that key (black key, white key front, or the narrow part between black keys), and at 30 checks per second no finger that is not playing touches a key and no finger joint sinks into one. Result at publication: 1806 presses, 0 errors.
- **Virtual hands:** WebGL2 ray marching of signed distance fields, overhead camera. Each hand is built from anatomical proportions (metacarpals blended into the palm, metacarpal heads, three phalanges per finger with tapering radii, thumb with CMC/MCP/IP joints, thenar, carpus and forearm); nails, cuticles and knuckle creases are shaded on the surface, with wrapped/subsurface skin lighting, soft shadows and ambient occlusion. Every key press has an allowed contact zone on its key. The hand is placed by a small optimiser (offset and turn) so that all pressing fingers reach with natural angles; fingers use a posture model (last phalanx upright on the key, natural knuckle and finger angles, joints clear of neighbouring keys), the thumb a two-bone IK; fingers that are not playing follow the key tops. Chords wider than a ninth are rolled and a held key is let go into the pedal when the hand must leave it. Keys go down when pressed and take the hand's colour.
- **Phones and tablets:** portrait layouts fit score-free waterfall, hands and a two-row transport on one screen; landscape phones show waterfall and hands side by side. Rendering resolution adapts to the device's frame rate. Audio is unlocked inside the first tap and uses the `playback` audio session (plays with the silent switch on, Safari 17+).

## Limitations
- The fingering is generated (mm. 84–89) or hand-edited (mm. 90–116); it is a sensible fingering, not a published editor's. Some places (the cadenza of m.110, inner voices under held notes in mm.103–109) have equally good alternatives.
- Hands are approximations: no finger-to-finger collision, and the thumb's pronation is simplified.
- Without WebGL2 the hand panel shows a notice; everything else works.

## Maintenance
Rebuild in the source project (`cd build`): `python3 build.py && python3 score_images.py`, `python3 render_video.py --hand-frames && node render_hands.mjs` (hand frames through headless Chromium on the GPU), `python3 render_video.py`, `python3 make_html.py`. Copy `dist/` over `site/` here and push; `node scripts/build-pages.mjs` runs `tests/check_site.mjs` before packaging.

## History
- 2026-11-28 — first publication: virtual hands with fingering for every note, phone and tablet layouts, video re-rendered with the hands.
- 2026-11-29 — overhead (top-down) hand view, finer hand model, hand-edited fingering for mm. 90–116, every finger checked on its key for every note; video re-rendered.
