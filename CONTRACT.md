# Contract: Notch-Filter Encryption: interactive presentation site

Course: Linear Circuits and Systems · 4-minute talk · Tel Aviv University

This file fixes the decisions, rules and function interfaces **before** implementation.
If something here changes, update this file in the same commit.

---

## 1. Key decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | Concept | Yuval (sender) adds a loud key tone to the message (series sources, KVL). Alon (receiver) removes it with a passive RLC notch tuned to the key frequency. Bituach Leumi (eavesdropper) probes the wire. | Simplest idea that shows superposition, $H(s)$, resonance and $Q$. |
| D2 | Allowed components | Voltage sources, R, L, C only. **No op-amps / transistors.** | Course scope: strictly linear elements. |
| D3 | Default parameters | $L = 10\,\text{mH}$, $C = 2.533\,\mu\text{F}$, $R = 10\,\Omega$ → $f_0 = 1\,\text{kHz}$, $Q \approx 6.28$ | Same values as `simulation/notch_encryption.sch`. |
| D4 | Signals | Two ideal sources in series: message $V_m$ = $1\,\text{V}$ at $200\,\text{Hz}$ + $1\,\text{V}$ at $2\,\text{kHz}$ (one source), key $V_k$: $A_k = 10\,\text{V}$ at $f_k = 1\,\text{kHz}$. Slides 4–7 and 9 all use this definition. | One message tone on each side of the notch. |
| D5 | Tech stack | Plain HTML + CSS + vanilla JavaScript, classic `<script>` tags, no build step. | Works by double-clicking `index.html`, on GitHub Pages, and offline in class. |
| D6 | Charts | Own lightweight canvas plotter (`js/plot.js`), no chart library. | Offline, full control of look and hover behaviour. |
| D7 | Math | KaTeX, **vendored** in `vendor/katex/` (no CDN). | Offline-safe LaTeX rendering. |
| D8 | Simulation model | Exact **steady-state** phasor solution of the LTI circuit. Sources are **sines** (like SPICE `SIN()`). The start-up transient is not drawn (mentioned in speaker notes). | Instant updates while dragging sliders; matches ngspice after ~10 ms. |
| D9 | Format | 16:9 stage (1920×1080) scaled to any window, big type, one idea per stop, HUD progress bar (see D15). | Presenting from a projector. |
| D11 | Frequency notation | Equations use angular frequency $\omega$ (the course's notation). Values are shown in rad/s **and** Hz, with $\omega = 2\pi f$ stated on slides 2 and 4. | The course works in $\omega$; the simulator and sliders use Hz. |
| D12 | Simulator evidence | Slide 8 shows **real ngspice output** (transient from switch-on, AC sweep) next to our formula, instead of a picture of the simulator schematic. | Shows what the steady-state formula can't (start-up transient) and proves the formula matches a circuit simulator. |
| D13 | Live audio (slide 10) | Slides 4–7 stay on the single-tone circuit. Slide 10 scales it: $N \in \{1, 2, 3, 4, 50\}$ key tones in series with Yuval's recorded voice, and $N$ parallel series-$L_iC_i$ branches after $R$ at Alon (every branch $Q = \omega_i L_i/R = 10$, $R = 10\,\Omega$: $L_i = QR/\omega_i$, $C_i = 1/(QR\omega_i)$). $N = 1..4$: the first $N$ of 350, 750, 1350, 2200 Hz, notches $f_i/10$ wide. $N = 50$: 250–3200 Hz (the speech band) evenly spaced in whole Hz (~60 Hz apart); the $Q = 10$ notches overlap, so the recovered voice sounds hollow (the bandwidth trade-off); the schematic uses ellipsis notation ($V_{k1..k3}, \dots, V_{k50}$; branches 1–3, ⋯, 50). Wire levels: voice peak 0.012, each key tone $0.9/\sqrt{N}$ (same key RMS for every $N$), random seeded phases. Key tones are exact double-precision sines looped from a 1 s buffer; one pre-settled bank (keys, wire, right-key and wrong-key notch chains) per $N$ runs all the time; choosing $N$ or the wrong key crossfades. Node 2 = the raw wire; node 3 = the same wire through Alon's exact parallel-branch circuit (`multiNotchSections`: its poles found numerically, $H(s)$ split into $N$ double-precision `IIRFilterNode` sections with a zero pair on each key), then a linear ×65 gain. Nodes 2 and 3 go to the speakers through a soft limiter (ceiling 0.95, linear below 0.85) that is after the circuit, never on the wire Alon receives. The $\lvert H(f)\rvert$ plot uses the exact parallel-branch formula (`multiNotchResponse`); the digital sections match it within 0.05 (bilinear warping) and are exactly 0 on every key. The voice is embedded as base64 in `data/audio_clips.js`. | The climax: one tone is easy to spot and doesn't mask speech, $N$ tones do, and the circuit stays linear. Embedding keeps double-click / offline use working. |
| D14 | Secret-sharing multi-tone Morse (slide 11) | Yuval plays $N = 50$ tones, 400–3400 Hz evenly spaced (whole Hz). He and Alon share $K = 4$ key indices `[4, 17, 29, 43]` (645, 1441, 2176, 3033 Hz). The message LIMP (`.-.. .. -- .--.`, 39 Morse units) is sent with 150 ms elements (dot 150 ms, dash 450 ms, 1 off inside a letter, 3 between letters, 7 between words, 2 off at each end: 43 elements, 6.45 s). In every element exactly 25 tones are on: a mark has all 4 key tones + 21 random decoys; a space has 0 or 1 random key tone (50/50) + decoys to 25. So the wire's loudness is flat and, over the clip, each tone is on about half the time. Alon: 4 series-$L_iC_i$ branches in parallel from the wire to $V_{out}$, $R_L = 10\,\Omega$ to ground, every branch with the same $L = 100$ mH and $C_i = 1/(\omega_i^2 L)$. So every band-pass has the same bandwidth $\Delta f = R_L/(2\pi L) = 15.9$ Hz (the tones are 61 Hz apart) and the same envelope time constant $\tau = 2L/R_L = 1/(\pi\Delta f) = 20$ ms, and $T_{dit} = 150\text{ ms} = 7.5\,\tau$: each dot and dash settles (ZSR) and dies away (ZIR) inside its element. (A fixed $Q = 30$ made the 3033 Hz branch 101 Hz wide, so its neighbours passed at 0.64.) The receiver is only R, L, C: no detector, rectifier or threshold. $\lvert H\rvert = 1$ on each key; every decoy is below 0.16, 38 of the 46 below 0.1. Right key: every mark's output power is above every space's, both in the steady-state estimate and in the last 60 % of each element of the simulated WAV (RMS: weakest mark 1.41 V, loudest space 0.75 V; a mark reaches 90 % in 30 ms); wrong key `[9, 21, 24, 35]` (951, 1686, 1869, 2543 Hz): they overlap. The wrong key was chosen by scoring every set of 4 decoys on this schedule: each tone is at least 245 Hz from every key (the wrong bank passes under 5 % of any key tone), 1 to 3 of the 4 are on in every element (never a silent gap, never a full chord), and their activity is uncorrelated with the Morse (r = 0.06). Played with the same gain as the right key it is just as loud (RMS ratio 0.95), so the difference is rhythm against babble, not volume. (The earlier `[9, 22, 33, 47]` went silent in 5 elements and was anti-correlated with the Morse, r = −0.20, because a mark leaves fewer decoys on: it sounded like faint inverted Morse.) Audio is pre-rendered by `voices/make_morse_tones.py` (exact 8-state circuit simulation, trapezoidal rule at 32 kHz with each resonance pre-warped; 16 kHz 16-bit WAVs) and embedded as base64 in `data/morse_audio.js`. The $\binom{N}{K}$ panel (N ∈ {20, 50, 100}, K 1–12) shows brute-force time at $10^9$ keys/s and says honestly that no search is needed: a key tone is on in every mark, so watching each tone over time exposes the key. | Shows a key the spectrum doesn't reveal, with only R, L, C at the receiver, and is honest about the timing leak. |\n
| D15 | Camera over a hero image, device-anchored stations | The stage is `assets/hero_stage.png` (2752×1536, shown 1936×1080 at x = −8 px, loaded with a relative `<img>` so `file://` works): Yuval (left, phone), Bituach Leumi (lower centre, red phone on the tapped line), Alon (right, earpiece). Only one layer moves: `.camera` (the image + an SVG of dashes flowing along the copper wire, drawn in the image's own 2576×1438 grid and running only on the overview). deck.js sets its `transform: translate3d(...) scale3d(...)` and a CSS `transition` (no Web Animations, no per-frame JS). Each station has a camera in `CAMS` (js/deck.js): the device point in the image (Yuval's phone ≈ (11 %, 32 %), the tap ≈ (50 %, 72 %), Alon's earpiece ≈ (92 %, 30 %), Alon's receiver circuit ≈ (80 %, 46 %)), a zoom (1.45–2.7) and where that point lands on screen, beside or below the panel; the camera is clamped so the image always covers the stage. Between two different devices: pull back to most of the picture (scale 1.08, 320 ms), then dive (530 ms, `cubic-bezier(0.22, 1, 0.36, 1)`); within Alon's receiver (4–7) and to / from the overview: one 850 ms move. Station panels 2–7 are screen-space (1:1, crisp), `opacity: 0; visibility: hidden; pointer-events: none` unless active, and open with a `clip-path` circle growing from the device (plus a pulsing ring on the device) once the camera has nearly arrived. Plots redraw only on their own input or resize, never during a move; the N-key audio warm-up (≈ 1 s of work) runs 1.1 s after arrival and is skipped when the presenter moves on. | Starts from a picture of the real situation (a tapped phone call) and makes every move cheap: one transformed image, nothing redrawn. |
## 2. Rules the project must keep

1. **Numbers match the simulator.** Physics functions must reproduce ngspice: $\lvert H(200\,\text{Hz})\rvert = 0.99945$, $\lvert H(2\,\text{kHz})\rvert = 0.99442$, $\lvert H(1\,\text{kHz})\rvert = 0$ (to $10^{-3}$). Checked by `tests/physics.test.js`.
2. **Fits without scrolling.** Every station card (1800×930) fits the 16:9 stage at any window size; no internal scrollbars.
3. **Readable from the back row.** No text smaller than 22 px at 1920×1080 stage size.
4. **Works offline.** No network requests at runtime.
5. **Sliders can't break anything.** Inputs are clamped; every displayed number is rounded.
6. **Clicker-friendly navigation.** → / ↓ / Space / PageDown = next station, ← / ↑ / PageUp = previous, Home / End, 1–7 = jump to a station, one mouse-wheel or trackpad gesture = one station, click a station pill to fly there; F = fullscreen, N = speaker notes, P = presenter window, D = dark/light theme. `#n` in the URL opens station *n*. A focused slider keeps its arrow keys.
7. **4-minute budget.** 7 stations; each has speaker notes and a target time (`data-time`) that add up to 4:00.
8. **One source of truth.** Circuit values live in one object (`DEFAULTS` in `js/physics.js`).

## 3. Station plan (target 4:00)

The camera moves over `assets/hero_stage.png` between 7 stations, each anchored on a device (D15). The bottom HUD has a progress bar and one pill per station.

| # | Station (device) | Interactive part | Time |
|---|---|---|---|
| 1 | Overview: the hero image with the signal flowing along the wire; title, the shared secret $\omega_0 = 1/\sqrt{LC}$, why $H^2 \neq 1$ | none | 0:30 |
| 2 | Yuval (his phone): two sources in series (KVL), the single-notch schematic, amplitude masking in time | slider key amplitude (V); toggle message overlay | 0:40 |
| 3 | Wire / FFT (Bituach Leumi's red-phone tap): time waveform and spectrum side by side (sines are LTI eigenfunctions) | wire follows $A_k$; spectrum toggle wire / Alon's output | 0:40 |
| 4 | Alon Filter (his earpiece): $H(s)$, live $\lvert H(f)\rvert$; views Bode / Wrong key / ngspice | sliders $L$, $C$, $R$; slider $f_k$ with leakage; ngspice transient + AC vs. formula | 0:45 |
| 5 | N-Notches (inside Alon's receiver): N keys, N parallel notches (Foster), live audio | buttons $N$ = 1, 2, 3, 4, 50; play buttons on $V_m$, $V_{ch}$, $V_{out}$; wrong-key toggle | 0:30 |
| 6 | Morse Secret (inside Alon's receiver): 50 tones on the wire, 4 carry LIMP | play buttons (wire, Alon right key, Alon wrong key); Spectrum / Time view; $N$ ∈ {20, 50, 100} and $K$ slider for $\binom{N}{K}$ (tabular digits, shrinks for 16-digit counts); Decode Morse → English (letters appear under each Morse group, then LIMP) | 0:35 |
| 7 | Output (pulled back from Alon's earpiece): recovered waveform, 3 takeaways, thanks | none | 0:20 |

The decisions above still use the old slide numbers: slides 1–3 → station 1, 4–5 → 2, 9 → 3, 6–8 → 4, 10 → 5, 11 → 6, 12 → 7.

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
| `leakage(Ak, fk, circuit)` | key amplitude, key frequency, circuit | leaked tone amplitude at Alon [V] |
| `multiKeySet(N)` | $N \in \{1,2,3,4,50\}$ | `{N, freqs, amp, R, Q}` for that key set (`amp` = $0.9/\sqrt{N}$ per tone) |
| `multiNotchBranches(freqs, R, Q, detune)` | key frequencies [Hz], Ω, branch $Q$, fractional mistuning | `[{L, C, f0}]`, one series-LC branch per key ($L = QR/\omega_0$, $C = 1/(QR\omega_0)$) |
| `multiNotchSections(R, branches, fs)` | Ω, branches, sample rate | `[{b, a}]`: the exact circuit as $N$ digital second-order sections (for `IIRFilterNode`) |
| `sectionsResponse(sections, f, fs)` | sections, frequency [Hz], sample rate | their $\lvert H\rvert$ at $f$ |
| `morseFreqs(N, fMin, fMax)` | count, Hz, Hz | the $N$ tone frequencies, evenly spaced, whole Hz |
| `morseUnits(text, pad)` | message (words separated by spaces), off elements at each end | `[bool]` one per dot-length element (true = mark) |
| `morseCode(text)` | message | Morse as text: letters separated by a space, words by ` / ` |
| `morseDecode(units)` | `[bool]` | the message (inverse of `morseUnits`; 7+ off = word gap) |
| `bpfBranches(freqs, L)` | Hz list, H | `[{f0, L, C}]`: one series LC per key, the same $L$ in every branch, $C = 1/(\omega_0^2 L)$ (with $R_L$: bandwidth $R_L/2\pi L$, $\tau = 2L/R_L$) |
| `bpfBankResponse(f, RL, branches)` | Hz, Ω, branches | $\lvert H\rvert$ of the parallel branches into $R_L$: $H = R_L Y/(1 + R_L Y)$ |
| `bpfBankCurve(RL, branches, fMin, fMax, n)` | Ω, branches, Hz, Hz, points | `{f, mag}` (keys included exactly) |
| `morseElementPower(schedule, freqs, RL, branches, A)` | on/off strings, Hz, Ω, branches, V | steady-state output power per element [V²] |
| `toneDuty(schedule)` | on/off strings | fraction of elements each tone is on (its line height over the clip) |
| `binomial(n, k)` | integers | exact $\binom{n}{k}$ as a BigInt |
| `multiNotchResponse(f, R, branches)` | frequency [Hz], Ω, branches | `{mag, phase}` of R followed by the branches in parallel |
| `multiBodeCurve(R, branches, fMin, fMax, n)` | Ω, branches, range [Hz], points | `{f, mag}` with every notch sampled exactly |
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
| `Deck.init({onEnter})` | callback `(stationIndex) => void` | builds the HUD pills, sets each panel's opening point, sets up keys, wheel, scaling, hash routing |
| `Deck.go(i)` / `Deck.next()` / `Deck.prev()` | station index (document order of `.station`) | moves the camera (pull back + dive between devices, else one 850 ms move) and opens that panel |
| `Deck.station(n)` | station number 1–7 | same as `Deck.go` for that station |
| `Deck.scale` | | current stage scale (used by `Plot` for the canvas backing-store size) |

### `js/main.js`

| Function | Inputs | Output |
|---|---|---|
| `bindSlider(id, {format, onInput})` | slider element id | wires value readout + callback |
| `setupEncryptSlide()` (2) · `setupWirePlot()`, `setupSpectrumSlide()` (3) · `setupKeySlide()`, `setupDecryptSlide()`, `setupSpiceSlide()`, `setupAlonViews()` (4) · `setupNKeySlide()`, `setupMorseSlide()` (5) · `setupOutputStation()` (6) | none | builds that station's plots and controls |

### `js/audio.js` (global `CircuitAudio`)

| Function | Inputs | Output |
|---|---|---|
| `new CircuitAudio(cfg)` | `{sets: [{N, freqs, amp, R, right, wrong}], voicePeak, outGain, ceiling}` (`right`/`wrong`: Alon's branches `[{L, C, f0}]`) | audio engine; one bank per set, graph built on the first click or `prepare()` |
| `audio.prepare()` | none | builds and starts the graph early so the notches are settled |
| `audio.toggle(node)` | 1 = $V_m$, 2 = $V_{ch}$, 3 = $V_{out}$ | starts / switches to / stops that node |
| `audio.setActive(index)` | index into `sets` | crossfades wire and output to that bank |
| `audio.setWrong(on)` | boolean | crossfades every bank to Alon's wrong-key (1% off) or right-key circuit |
| `audio.setLoop(on)` / `audio.stop()` | boolean / none | repeat on/off, stop |

### `voices/make_key_tone.py`

| Function | Inputs | Output |
|---|---|---|
| script (run once) | voice WAV in `voices/` | `voices/key_tone.wav` (1 kHz, 16-bit, 44.1 kHz, voice length) + `data/audio_clips.js` (voice as base64) |

### `voices/make_morse_tones.py`

| Function | Inputs | Output |
|---|---|---|
| script (run once, standard library only) | constants mirroring `DEFAULTS.morseShare` | `voices/morse_50_wire.wav`, `voices/morse_alon_correct.wav`, `voices/morse_alon_wrong.wav` (16 kHz, 16-bit) + `data/morse_audio.js` defining `window.MORSE_AUDIO = {wire, correct, wrong (base64 WAVs), morseText, morseAscii, decodedText, letters, freqs, keys, wrongKeys, L, RL, dot, rate, units, schedule, env:{dt, wire, correct, wrong}, wavGain}` |

### `simulation/export_results.py`

| Function | Inputs | Output |
|---|---|---|
| script (run once) | `simulation/export_results.cir`, ngspice on PATH | `data/ngspice_results.js` defining `window.NGSPICE = {source, tran:{t_ms, ch, msg, out}, ac:{f, mag}}` |

Simulator data is shipped as a `.js` file (not JSON + `fetch`) so it also loads when `index.html` is opened by double-click.

## 5. Repository layout

```
index.html            hero camera, station panels, HUD (all text lives here)
css/style.css         theme, layout, 16:9 stage, camera and panels
assets/hero_stage.png the overview picture the camera moves over
js/physics.js         circuit math (single source of truth)
js/plot.js            canvas plotter
js/deck.js            camera (CAMS per station), HUD, notes, presenter window
js/main.js            wires stations to physics + plots
js/audio.js           Web Audio engine for the N-key audio demo
js/schematic.js       SVG schematic (N ≤ 4 in full, N = 50 with ellipses)
voices/               voice recording, key_tone.wav, make_key_tone.py, morse_*.wav, make_morse_tones.py
data/                 pre-computed ngspice results + embedded audio clips (generated)
vendor/katex/         offline KaTeX
simulation/           Qucs-S schematic + ngspice netlist
tests/physics.test.js node tests vs. ngspice numbers
CONTRACT.md           this file
README.md             how to run, present and edit
```
