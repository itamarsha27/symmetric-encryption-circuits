# Hiding a message inside a tone: notch-filter encryption

Interactive presentation for our **Linear Circuits and Systems** talk (Tel Aviv University, 4 minutes).

**Yuval** (sender) hides a message by adding a loud key tone to it (voltage sources in series, so KVL adds them).
**Alon** (receiver) removes the tone with a passive **RLC notch filter** tuned to the key frequency.
**Bituach Leumi** (eavesdropper) listens on the wire and only hears the masked signal.
Only voltage sources, resistors, inductors and capacitors are used, so everything is linear.

$$H(s) = \frac{s^2LC + 1}{s^2LC + sRC + 1}, \qquad \omega_0 = \frac{1}{\sqrt{LC}}, \qquad Q = \frac{1}{R}\sqrt{\frac{L}{C}}$$

Design values: $L = 10\,\text{mH}$, $C = 2.533\,\mu\text{F}$, $R = 10\,\Omega$ → $f_0 = 1\,\text{kHz}$, $Q \approx 6.28$.

---

## This branch: `yoav-3d-spatial-deck` (spatial phone-zoom version)

The team has two versions of the same talk to compare. Both have the same physics, plots, audio, ngspice data and tests. Only the way the deck is presented is different.

| | `yoav-work-on-simulation` (classic) | `yoav-3d-spatial-deck` (this branch) |
|---|---|---|
| Format | 12 slides, one after another | 7 stations on one picture, with a camera that zooms between them |
| Opening | title slide | `assets/hero_stage.png`: Yuval on his phone, Bituach Leumi tapping the line with a red phone, Alon with his earpiece, and a live animated signal flowing along the copper wire |
| Moving between parts | slide change | the camera pulls back so the audience sees the wire, then dives into the next person's device (320 ms + 530 ms) |
| Navigation | progress bar | bottom HUD with 7 clickable station pills (`1. Overview` … `7. Output`), keys 1–7 |

What this branch adds:

- **7-station spatial stage (2.5D):** each station is tied to a device in the picture. Station 2 is Yuval's phone and station 3 is Bituach Leumi's red-phone tap. Station 4 is Alon's earpiece, and stations 5 (N-Notches) and 6 (Morse Secret) zoom inside Alon's receiver. Station 7 pulls back from the earpiece to show the output. Each station's panel opens out of its device.
- **Live signal flow:** on the overview, dashes run along the copper wire from Yuval's phone to the tap, up its coiled cord, and on to Alon's earpiece.
- **Zero-lag CSS 3D transitions:** only the picture moves, using a plain CSS transition on `translate3d` + `scale3d`. Panels are drawn 1:1 in screen space and stay hidden unless active. Nothing is redrawn while the camera moves.
- **Device-anchored zoom targets:** the `CAMS` table in `js/deck.js` holds, for each station, the device point in the picture, the zoom, and where that point lands on screen.
- **Bottom HUD navigation:** a progress bar, 7 station pills, and theme / fullscreen / notes buttons.

Switch between the two versions (commit or stash your own changes first):

```bash
git fetch origin
git checkout yoav-work-on-simulation   # classic 12-slide version
git checkout yoav-3d-spatial-deck      # this 3D spatial version
```

Then open `index.html` (double-click works; everything runs offline).

**Hebrew 4-minute presentation script, a split for 4 presenters, and points for team discussion:** [`PRESENTATION_GUIDE_HE.md`](PRESENTATION_GUIDE_HE.md).

---

## Open the slides

- **Locally:** double-click `index.html`. It works fully offline (no internet needed in class).
- **Online with GitHub Pages:** repo **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** → Save.
  After a minute the slides are at `https://<user>.github.io/<repo>/`.

## Presenting

| Key | Action |
|---|---|
| → · ↓ · Space · PageDown | next station (works with presentation clickers) |
| ← · ↑ · PageUp | previous station |
| Home / End | overview / last station |
| **1**–**7** | fly straight to that station |
| mouse wheel / trackpad | one gesture = one station |
| **F** | fullscreen |
| **N** | speaker notes overlay (for rehearsing) |
| **P** | presenter window: notes, next station, target time and a 4:00 timer. Keep it on the laptop screen and the slides on the projector |
| **D** | dark / light theme |

Click a station pill in the bottom bar to fly there. Add `#4` to the URL to open station 4 directly.
Hover any plot to read exact values. After you drag a slider, the arrow keys go back to moving the camera.

## Stations

The deck opens on `assets/hero_stage.png`: Yuval (left) on his phone, Bituach Leumi (centre) tapping the line with a red phone, Alon (right) with his earpiece, and the signal flowing along the copper wire.
Each station zooms the camera onto that person's device and opens a panel out of it. Between two different people the camera first pulls back so you see the wire, then dives in.
The pills in the bottom bar (and keys 1–7) go straight to a station.

| # | Station | Interactive | Target time |
|---|---|---|---|
| 1 | Overview: the hero picture, with the signal flowing along the wire; the shared secret $\omega_0 = 1/\sqrt{LC}$, why $H^2 \neq 1$ | none | 0:30 |
| 2 | Yuval (zoom into his phone): two sources in series (KVL), the key masks the message | key amplitude (V); show / hide message | 0:40 |
| 3 | Wire / FFT (zoom into Bituach Leumi's red-phone tap): waveform and spectrum side by side | wire follows $A_k$; spectrum wire / Alon's output | 0:40 |
| 4 | Alon Filter (zoom into his earpiece): $H(s)$ and the notch; Bode / Wrong key / ngspice views | $L$, $C$, $R$; Yuval's key frequency $f_k$; ngspice transient + AC sweep | 0:45 |
| 5 | N-Notches (inside Alon's receiver): N keys and N parallel notches (Foster), live audio | $N$ = 1, 2, 3, 4, 50; play buttons; wrong key | 0:30 |
| 6 | Morse Secret (inside Alon's receiver): 50 tones, 4 carry the message LIMP | play wire / right key / wrong key; spectrum or time view; $\binom{N}{K}$ slider; Decode Morse | 0:35 |
| 7 | Output (pulled back from Alon's earpiece): the recovered message and three takeaways | none | 0:20 |

Stations 2–4 use the single-tone circuit ($N = 1$, key at 1 kHz). Station 5 is the live audio climax (station 6 adds the Morse secret):
Yuval adds $N$ key tones to his recorded voice, and Alon uses $N$ parallel $L_iC_i$ branches after $R$,
one notch per tone. Still only R, L, C, so still linear. The schematic, the $\lvert H(f)\rvert$ plot and the audio all follow the
$N$ buttons `1 | 2 | 3 | 4 | 50` (the number keys now jump between stations).

| $N$ | Key frequencies | Alon's branches | Notch width |
|---|---|---|---|
| 1–4 | first $N$ of 350, 750, 1350, 2200 Hz | $Q = 10$, $R = 10\,\Omega$ | $f_i/10$ |
| 50 | 250–3200 Hz (the speech band), evenly spaced, whole Hz (every 60–61 Hz) | $Q = 10$, $R = 10\,\Omega$ | $f_i/10$ (they overlap) |

Every branch has $Q = \omega_i L_i / R = 10$ (close to station 4's 6.28), i.e. $L_i = QR/\omega_i$, $C_i = 1/(QR\omega_i)$. For $N = 50$ the schematic uses textbook notation
($V_{k1}, V_{k2}, V_{k3}, \dots, V_{k50}$ and branches 1, 2, 3, ⋯, 50) and the plot shows a comb of 50 notches. At $N = 50$ the notches overlap in the upper
speech band, so Alon's recovered voice sounds hollow (still understandable): the trade-off between hiding the voice and keeping its bandwidth.

- Click **1** (Yuval: clean voice), **2** (Bituach Leumi: the wire) or **3** (Alon: recovered voice). Switching nodes keeps the playback position.
- Levels on the wire: voice peak 0.012 (38 dB below the key), each key tone $0.9/\sqrt{N}$, so the key is equally loud (RMS 0.64) for every $N$ and more tones cover more of the speech band. Tones get random (seeded) phases so they never line up into spikes; $N = 50$ is a dense hum over the whole speech band.
- Node 2 plays the raw wire (voice + keys, no notches). Node 3 plays that same wire through Alon's exact circuit, then a linear ×65 gain (voice peak 0.78). The circuit is played exactly: `multiNotchSections` finds the poles of the parallel-branch $H(s)$ and splits it into $N$ second-order sections, one zero pair on each key, so what you hear is the plotted $\lvert H(f)\rvert$ (a chain of independent notches would instead wipe out most of the band at $N = 50$). Node 1 uses the same ×65 so 1 and 3 can be compared.
- The audio engine keeps one bank per $N$ running (tones, wire, and two filter chains: right key and wrong key), so every notch is already settled; choosing $N$ or toggling the wrong key just crossfades. Arriving at the station warms the banks up.
- Precision: the key is ~50 dB above the voice and Alon amplifies ×65, so the key must cancel to about −100 dB. The key tones are exact double-precision sines looped from a 1-second buffer (whole-Hz frequencies loop seamlessly), and the sections are double-precision `IIRFilterNode`s. (`OscillatorNode`s and chained `BiquadFilterNode`s each left an audible residue.) Measured key residue at Alon after ×65: below 0.0001.
- **Wrong key** detunes all of Alon's branches by 1%: the tones come back. A speaker-protection soft limiter (ceiling 0.95, exactly linear below 0.85, so the recovered voice is untouched) on nodes 2 and 3 keeps the loud wire and the wrong key from blasting the room. It sits after the circuit: Alon always receives the exact, unclipped wire.
- Turn the room audio up before the talk.

## Editing

- **Station text and speaker notes:** `index.html`. Each station is a `<section class="station">` (`data-station`, `data-pill`, `data-time`), and its notes are in `<aside class="notes">`.
- **Camera per station:** `CAMS` at the top of `js/deck.js` (device point in the picture, zoom, where it lands on screen); panel boxes are `.station.panel[data-station="n"]` in `css/style.css`.
  Math uses LaTeX between `$...$` (rendered offline with KaTeX).
- **Team names:** search `Name 1` in `index.html`.
- **Circuit values:** `DEFAULTS` at the top of `js/physics.js` (single source of truth).
- **Colours / fonts:** CSS variables at the top of `css/style.css`.

See [`CONTRACT.md`](CONTRACT.md) for the design decisions, rules and function interfaces.

## Simulation files

`simulation/notch_encryption.sch` is the same circuit for **Qucs-S** (tested with 26.1.1 + ngspice).
Open it and press **F2**: it runs a 20 ms transient (`ch`, `msg`, `out`) and an AC sweep of $\lvert H\rvert$ in dB.

`simulation/notch_encryption.cir` is a standalone ngspice netlist:

Station 4 (ngspice view) shows real ngspice results stored in `data/ngspice_results.js`. If you change the circuit, regenerate them:

```bash
python3 simulation/export_results.py   # needs ngspice installed
```

Quick check of the circuit on its own:

```bash
ngspice -b simulation/notch_encryption.cir
# notch_depth ≈ -83 dB at 1000 Hz; |out - msg| < 0.2 V after 10 ms
```

## Audio files

`voices/` holds Yuval's recorded voice message and `key_tone.wav` (1000 Hz sine, 16-bit PCM, 44.1 kHz, same length as the voice; a standalone reference file, since station 5 synthesizes its key tones live).
If you replace the voice recording, regenerate the key tone and the embedded copy of the voice used by station 5:

```bash
python voices/make_key_tone.py   # writes voices/key_tone.wav and data/audio_clips.js
```

`data/audio_clips.js` holds the voice WAV as base64, because browsers block loading local files with `fetch()` when `index.html` is opened by double-click.

Station 6's Morse audio is pre-rendered (standard-library Python, takes a few seconds):

```bash
python voices/make_morse_tones.py   # writes voices/morse_50_wire.wav, morse_alon_correct.wav, morse_alon_wrong.wav and data/morse_audio.js
```

The message is LIMP (`.-.. .. -- .--.`), with 150 ms Morse elements (dot 150 ms, dash 450 ms; 6.45 s in all).
It keeps 25 of 50 tones (400–3400 Hz) on in every element; a mark has all 4 secret key tones on, a space at most one.
Alon's output is an exact simulation of his 4 parallel series-LC band-passes into $R_L = 10\,\Omega$. Every branch has the same $L = 100$ mH, so every band-pass has bandwidth $\Delta f = R_L/2\pi L \approx 16$ Hz (tones are 61 Hz apart) and time constant $\tau = 2L/R_L = 20$ ms. A 150 ms dot is $7.5\,\tau$, so each dot and dash settles and decays fully: plain RLC transients, no detector or threshold.

## Tests

The website's math is checked against the ngspice results:

```bash
node tests/physics.test.js
```

## Project structure

```
index.html            hero camera, station panels, HUD (all text lives here)
PRESENTATION_GUIDE_HE.md  Hebrew 4-minute script, presenter split, team discussion points
assets/hero_stage.png the overview picture (Yuval, Bituach Leumi, Alon)
css/style.css         theme, layout, 16:9 stage
js/physics.js         circuit math (single source of truth)
js/plot.js            dependency-free canvas plotter
js/deck.js            camera over the picture, HUD pills, notes, presenter window
js/main.js            connects stations, sliders and plots
js/audio.js           Web Audio engine for the N-key audio demo (station 5)
js/schematic.js       draws station 5's circuit (N = 1..4 in full, N = 50 with ellipses)
voices/               voice recording, key_tone.wav, station 6's Morse WAVs, and the scripts that make them
data/                 ngspice results (station 4), the embedded voice clip (station 5) and Morse audio (station 6), generated
vendor/katex/         KaTeX (MIT licence) for offline LaTeX
simulation/           Qucs-S schematic + ngspice netlist
tests/                physics tests
```
