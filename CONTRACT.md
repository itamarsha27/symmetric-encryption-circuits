# Contract: Notch-Filter Encryption: interactive presentation site

Course: Linear Circuits and Systems · 4-minute talk · Tel Aviv University

This file fixes the decisions, rules and function interfaces **before** implementation.
If something here changes, update this file in the same commit.

---

## 1. Key decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | Concept | Alice adds a loud key tone to the message (series sources, KVL). Bob removes it with a passive RLC notch tuned to the key frequency. | Simplest idea that shows superposition, $H(s)$, resonance and $Q$. |
| D2 | Allowed components | Voltage sources, R, L, C only. **No op-amps / transistors.** | Course scope: strictly linear elements. |
| D3 | Default parameters | $L = 10\,\text{mH}$, $C = 2.533\,\mu\text{F}$, $R = 10\,\Omega$ → $f_0 = 1\,\text{kHz}$, $Q \approx 6.28$ | Same values as `simulation/notch_encryption.sch`. |
| D4 | Signals | Message: $1\,\text{V}$ at $200\,\text{Hz}$ + $1\,\text{V}$ at $2\,\text{kHz}$. Key: $A_k = 10\,\text{V}$ at $f_k = 1\,\text{kHz}$. | One message tone on each side of the notch. |
| D5 | Tech stack | Plain HTML + CSS + vanilla JavaScript, classic `<script>` tags, no build step. | Works by double-clicking `index.html`, on GitHub Pages, and offline in class. |
| D6 | Charts | Own lightweight canvas plotter (`js/plot.js`), no chart library. | Offline, full control of look and hover behaviour. |
| D7 | Math | KaTeX, **vendored** in `vendor/katex/` (no CDN). | Offline-safe LaTeX rendering. |
| D8 | Simulation model | Exact **steady-state** phasor solution of the LTI circuit. Sources are **sines** (like SPICE `SIN()`). The start-up transient is not drawn (mentioned in speaker notes). | Instant updates while dragging sliders; matches ngspice after ~10 ms. |
| D9 | Format | 16:9 slide stage scaled to any window, "PowerPoint vibe": one idea per slide, big type, progress bar. | Presenting from a projector. |
| D11 | Frequency notation | Equations use angular frequency $\omega$ (the course's notation). Values are shown in rad/s **and** Hz, with $\omega = 2\pi f$ stated on slides 2 and 4. | The course works in $\omega$; the simulator and sliders use Hz. |
| D12 | Simulator evidence | Slide 8 shows **real ngspice output** (transient from switch-on, AC sweep) next to our formula, instead of a picture of the simulator schematic. | Shows what the steady-state formula can't (start-up transient) and proves the formula matches a circuit simulator. |
| D10 | Language | English. All slide text lives in `index.html` so it's easy to translate. | Can switch to Hebrew later. |

## 2. Rules the project must keep

1. **Numbers match the simulator.** Physics functions must reproduce ngspice: $\lvert H(200\,\text{Hz})\rvert = 0.99945$, $\lvert H(2\,\text{kHz})\rvert = 0.99442$, $\lvert H(1\,\text{kHz})\rvert = 0$ (to $10^{-3}$). Checked by `tests/physics.test.js`.
2. **Fits without scrolling.** Every slide fits the 16:9 stage at any window size.
3. **Readable from the back row.** No text smaller than 22 px at 1920×1080 stage size.
4. **Works offline.** No network requests at runtime.
5. **Sliders can't break anything.** Inputs are clamped; every displayed number is rounded.
6. **Clicker-friendly navigation.** → / Space / PageDown = next, ← / PageUp = previous, Home / End, F = fullscreen, N = speaker notes, D = dark/light theme, `#n` in the URL opens slide *n*.
7. **4-minute budget.** 10 slides; each has speaker notes with a target time.
8. **One source of truth.** Circuit values live in one object (`DEFAULTS` in `js/physics.js`).

## 3. Slide plan (target ≈ 4:00)

| # | Slide | Interactive part | Time |
|---|---|---|---|
| 1 | Title | none | 0:15 |
| 2 | The problem: Alice, Bob, Eve, a shared secret | none | 0:25 |
| 3 | Why Bob can't just "run the same circuit": $H^2(s) \neq 1$ | none | 0:20 |
| 4 | The circuit: series sources (KVL) + RLC notch | schematic | 0:30 |
| 5 | Encryption: what Eve sees | slider $A_k$; toggle message overlay | 0:30 |
| 6 | The key: resonance and $H(f)$ | sliders $L$, $C$, $R$; live $\omega_0$, $Q$, $\Delta f$ | 0:30 |
| 7 | Decryption, and the wrong key | slider $f_k$; live leakage | 0:35 |
| 8 | Checked in ngspice: real transient + AC sweep vs. formula | hover (pre-computed simulator data) | 0:20 |
| 9 | Limitations: Eve's spectrum, tolerances | spectrum toggle Eve / Bob | 0:20 |
| 10 | Takeaways + thanks | none | 0:05 |

## 4. Key functions

### `js/physics.js` (global `Physics`)

| Function | Inputs | Output |
|---|---|---|
| `resonantFrequency(L, C)` | $L$ [H], $C$ [F] | $f_0$ [Hz] $= \frac{1}{2\pi\sqrt{LC}}$ |
| `qualityFactor(R, L, C)` | Ω, H, F | $Q = \frac{1}{R}\sqrt{L/C}$ |
| `notchBandwidth(R, L)` | Ω, H | $\Delta f = \frac{R}{2\pi L}$ [Hz] |
| `notchResponse(f, R, L, C)` | frequency [Hz] + circuit | `{mag, phase}` of $H(j2\pi f)$, phase in rad |
| `signalAt(components, t)` | `[{A, f, phase}]`, time [s] | voltage [V] |
| `channelWave(components, tArr)` | components, time array | `Float64Array` of $V_{ch}(t)$ |
| `bobWave(components, circuit, tArr)` | components, `{R, L, C}`, time array | `Float64Array` of steady-state $V_{out}(t)$ |
| `bodeCurve(circuit, fMin, fMax, n)` | circuit, range [Hz], points | `{f, mag, magDb}` (log-spaced) |
| `leakage(Ak, fk, circuit)` | key amplitude, key frequency, circuit | leaked tone amplitude at Bob [V] |
| `linspace(a, b, n)` / `logspace(a, b, n)` | numbers | `Float64Array` |

### `js/plot.js` (global `Plot`)

| Function | Inputs | Output |
|---|---|---|
| `new Plot(canvas, options)` | `<canvas>`, `{x:{label,min,max,log}, y:{label,min,max}, hover}` | plot object (auto-resizes) |
| `plot.setSeries(list)` | `[{x, y, color, width, dash, name}]` | redraws |
| `plot.setStems(list)` | `[{x, y, color, label}]` (spectrum lines) | redraws |
| `plot.setAxes(partial)` | `{x?, y?}` | redraws |
| `plot.addMarker(x, label)` | vertical guide line | redraws |

### `js/deck.js` (global `Deck`)

| Function | Inputs | Output |
|---|---|---|
| `Deck.init({onEnter})` | callback `(slideIndex) => void` | sets up keys, scaling, hash routing |
| `Deck.go(i)` / `Deck.next()` / `Deck.prev()` | slide index | changes slide |

### `js/main.js`

| Function | Inputs | Output |
|---|---|---|
| `bindSlider(id, {format, onInput})` | slider element id | wires value readout + callback |
| `setupEncryptSlide()` · `setupKeySlide()` · `setupDecryptSlide()` · `setupSpiceSlide()` · `setupSpectrumSlide()` | none | builds that slide's plots and controls |

### `simulation/export_results.py`

| Function | Inputs | Output |
|---|---|---|
| script (run once) | `simulation/export_results.cir`, ngspice on PATH | `data/ngspice_results.js` defining `window.NGSPICE = {source, tran:{t_ms, ch, msg, out}, ac:{f, mag}}` |

Simulator data is shipped as a `.js` file (not JSON + `fetch`) so it also loads when `index.html` is opened by double-click.

## 5. Repository layout

```
index.html            slides (all text lives here)
css/style.css         theme, layout, 16:9 stage
js/physics.js         circuit math (single source of truth)
js/plot.js            canvas plotter
js/deck.js            slide navigation
js/main.js            wires slides to physics + plots
data/                 pre-computed ngspice results (generated)
vendor/katex/         offline KaTeX
simulation/           Qucs-S schematic + ngspice netlist
tests/physics.test.js node tests vs. ngspice numbers
CONTRACT.md           this file
README.md             how to run, present and edit
```
