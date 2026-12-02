# Hiding a message inside a tone: notch-filter encryption

Interactive presentation for our **Linear Circuits and Systems** talk (Tel Aviv University, 4 minutes).

**Yuval** (sender) hides a message by adding a loud key tone to it (voltage sources in series, so KVL adds them).
**Alon** (receiver) removes the tone with a passive **RLC notch filter** tuned to the key frequency.
**Bituach Leumi** (eavesdropper) listens on the wire and only hears the masked signal.
Only voltage sources, resistors, inductors and capacitors are used, so everything is linear.

$$H(s) = \frac{s^2LC + 1}{s^2LC + sRC + 1}, \qquad \omega_0 = \frac{1}{\sqrt{LC}}, \qquad Q = \frac{1}{R}\sqrt{\frac{L}{C}}$$

Design values: $L = 10\,\text{mH}$, $C = 2.533\,\mu\text{F}$, $R = 10\,\Omega$ → $f_0 = 1\,\text{kHz}$, $Q \approx 6.28$.

---

## Open the slides

- **Locally:** double-click `index.html`. It works fully offline (no internet needed in class).
- **Online with GitHub Pages:** repo **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** → Save.
  After a minute the slides are at `https://<user>.github.io/<repo>/`.

## Presenting

| Key | Action |
|---|---|
| → · Space · PageDown | next slide (works with presentation clickers) |
| ← · PageUp | previous slide |
| Home / End | first / last slide |
| **F** | fullscreen |
| **N** | speaker notes overlay (for rehearsing) |
| **P** | presenter window: notes, next slide and a 4:00 timer. Keep it on the laptop screen and the slides on the projector |
| **D** | dark / light theme |

Add `#5` to the URL to open slide 5 directly. Hover any plot to read exact values.
After you drag a slider, the arrow keys go back to changing slides.

## Slides

| # | Slide | Interactive | Target time |
|---|---|---|---|
| 1 | Title | none | 0:15 |
| 2 | The problem: Yuval, Alon, Bituach Leumi | none | 0:25 |
| 3 | Why not "the same circuit twice": $H^2 \neq 1$ | none | 0:20 |
| 4 | The circuit: two sources in series ($V_k$ key, $V_m$ message), then an RLC notch | schematic | 0:30 |
| 5 | Encryption: what Bituach Leumi sees | key amplitude $A_k$ | 0:30 |
| 6 | The key: resonance and $\lvert H(f)\rvert$ | $L$, $C$, $R$ | 0:30 |
| 7 | Decryption and the wrong key | Yuval's key frequency $f_k$ | 0:35 |
| 8 | Checked in ngspice: start-up transient + AC sweep | hover | 0:20 |
| 9 | Limitations: Bituach Leumi's spectrum | wire / output toggle | 0:20 |
| 10 | N keys, N notches: live audio demo | $N$ = 1, 2, 3, 4, 50 key tones; play buttons on the 3 nodes; wrong key | 0:40 |
| 11 | Takeaways + questions | none | 0:05 |

Slides 4–7 use the single-tone circuit ($N = 1$, key at 1 kHz). Slide 10 is the live audio climax:
Yuval adds $N$ key tones to his recorded voice, and Alon uses $N$ parallel $L_iC_i$ branches after $R$,
one notch per tone. Still only R, L, C, so still linear. The schematic, the $\lvert H(f)\rvert$ plot and the audio all follow the
$N$ buttons `1 | 2 | 3 | 4 | 50` (keyboard on that slide: 1–4, and 5 for $N = 50$).

| $N$ | Key frequencies | Alon's $R$ | Notch width $R/(2\pi L)$ |
|---|---|---|---|
| 1–4 | first $N$ of 180, 320, 520, 780 Hz | 10 Ω | 16 Hz |
| 50 | 120–950 Hz, evenly spaced (every 16.9 Hz) | 1 Ω | 1.6 Hz |

Every branch has $L = 100\,$mH and $C_i = 1/(\omega_i^2 L)$. For $N = 50$ the schematic uses textbook notation
($V_{k1}, V_{k2}, V_{k3}, \dots, V_{k50}$ and branches 1, 2, 3, ⋯, 50) and the plot shows a comb of 50 notches. The smaller $R$ keeps
the 50 notches narrow enough not to overlap, so the voice between them survives.

- Click **1** (Yuval: clean voice), **2** (Bituach Leumi: the wire) or **3** (Alon: recovered voice). Switching nodes keeps the playback position.
- Levels on the wire: voice peak 0.06, key tones 0.90 in total (0.90/N each). With $N = 1$ some speech still bleeds through; more tones mask more of it, and $N = 50$ is a dense low hum.
- Alon's output: $N$ cascaded notch biquads (one per branch: $f_i$ and $Q_i = \sqrt{L/C_i}/R$), then a linear ×15 gain. Node 1 uses the same ×15 so 1 and 3 can be compared.
- The audio engine keeps one bank (tones + notches) per $N$ running, so every notch is already settled; choosing $N$ crossfades between banks. (A 1.6 Hz notch needs about a second to settle, and ×15 would make live retuning audible.) Entering the slide warms the banks up.
- **Wrong key** detunes all of Alon's branches by 1%: the tones come back. A speaker-protection soft limiter (exactly linear below 0.92 of full scale, so the recovered voice is untouched) keeps that from blasting the room.
- Turn the room audio up before the talk.

## Editing

- **Slide text and speaker notes:** `index.html`. Each slide is a `<section class="slide">`, and its notes are in `<aside class="notes">`.
  Math uses LaTeX between `$...$` (rendered offline with KaTeX).
- **Team names:** search `Name 1` in `index.html`.
- **Circuit values:** `DEFAULTS` at the top of `js/physics.js` (single source of truth).
- **Colours / fonts:** CSS variables at the top of `css/style.css`.

See [`CONTRACT.md`](CONTRACT.md) for the design decisions, rules and function interfaces.

## Simulation files

`simulation/notch_encryption.sch` is the same circuit for **Qucs-S** (tested with 26.1.1 + ngspice).
Open it and press **F2**: it runs a 20 ms transient (`ch`, `msg`, `out`) and an AC sweep of $\lvert H\rvert$ in dB.

`simulation/notch_encryption.cir` is a standalone ngspice netlist:

Slide 8 shows real ngspice results stored in `data/ngspice_results.js`. If you change the circuit, regenerate them:

```bash
python3 simulation/export_results.py   # needs ngspice installed
```

Quick check of the circuit on its own:

```bash
ngspice -b simulation/notch_encryption.cir
# notch_depth ≈ -83 dB at 1000 Hz; |out - msg| < 0.2 V after 10 ms
```

## Audio files

`voices/` holds Yuval's recorded voice message and `key_tone.wav` (1000 Hz sine, 16-bit PCM, 44.1 kHz, same length as the voice; a standalone reference file, since slide 10 synthesizes its key tones live).
If you replace the voice recording, regenerate the key tone and the embedded copy of the voice used by slide 10:

```bash
python voices/make_key_tone.py   # writes voices/key_tone.wav and data/audio_clips.js
```

`data/audio_clips.js` holds the voice WAV as base64, because browsers block loading local files with `fetch()` when `index.html` is opened by double-click.

## Tests

The website's math is checked against the ngspice results:

```bash
node tests/physics.test.js
```

## Project structure

```
index.html            slides (all text lives here)
css/style.css         theme, layout, 16:9 stage
js/physics.js         circuit math (single source of truth)
js/plot.js            dependency-free canvas plotter
js/deck.js            slide navigation, notes, presenter window
js/main.js            connects slides, sliders and plots
js/audio.js           Web Audio engine for the N-key audio demo (slide 10)
js/schematic.js       draws slide 10's circuit (N = 1..4 in full, N = 50 with ellipses)
voices/               voice recording, key_tone.wav and the script that makes it
data/                 ngspice results (slide 8) and the embedded voice clip (slide 10), generated
vendor/katex/         KaTeX (MIT licence) for offline LaTeX
simulation/           Qucs-S schematic + ngspice netlist
tests/                physics tests
```
