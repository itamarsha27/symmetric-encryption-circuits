# Hiding a message inside a tone: notch-filter encryption

Interactive presentation for our **Linear Circuits and Systems** talk (Tel Aviv University, 4 minutes).

Alice hides a message by adding a loud key tone to it (three voltage sources in series, so KVL adds them).
Bob removes the tone with a passive **RLC notch filter** tuned to the key frequency.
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
| 2 | The problem: Alice, Bob, Eve | none | 0:25 |
| 3 | Why not "the same circuit twice": $H^2 \neq 1$ | none | 0:20 |
| 4 | The circuit | schematic | 0:30 |
| 5 | Encryption: what Eve sees | key amplitude $A_k$ | 0:30 |
| 6 | The key: resonance and $\lvert H(f)\rvert$ | $L$, $C$, $R$ | 0:30 |
| 7 | Decryption and the wrong key | Alice's key frequency $f_k$ | 0:35 |
| 8 | Checked in ngspice: start-up transient + AC sweep | hover | 0:20 |
| 9 | Limitations: Eve's spectrum | Eve / Bob toggle | 0:20 |
| 10 | Takeaways + questions | none | 0:05 |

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
data/                 ngspice results shown on slide 8 (generated)
vendor/katex/         KaTeX (MIT licence) for offline LaTeX
simulation/           Qucs-S schematic + ngspice netlist
tests/                physics tests
```
