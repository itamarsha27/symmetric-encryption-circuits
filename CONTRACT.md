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
| D9 | Format | 16:9 slide stage scaled to any window, "PowerPoint vibe": one idea per slide, big type, progress bar. | Presenting from a projector. |
| D11 | Frequency notation | Equations use angular frequency $\omega$ (the course's notation). Values are shown in rad/s **and** Hz, with $\omega = 2\pi f$ stated on slides 2 and 4. | The course works in $\omega$; the simulator and sliders use Hz. |
| D12 | Simulator evidence | Slide 8 shows **real ngspice output** (transient from switch-on, AC sweep) next to our formula, instead of a picture of the simulator schematic. | Shows what the steady-state formula can't (start-up transient) and proves the formula matches a circuit simulator. |
| D13 | Live audio (slide 10) | Slides 4–7 stay on the single-tone circuit. Slide 10 scales it: $N \in \{1, 2, 3, 4, 50\}$ key tones in series with Yuval's recorded voice, and $N$ parallel series-$L_iC_i$ branches after $R$ at Alon (every branch $Q = \omega_i L_i/R = 10$, $R = 10\,\Omega$: $L_i = QR/\omega_i$, $C_i = 1/(QR\omega_i)$). $N = 1..4$: the first $N$ of 350, 750, 1350, 2200 Hz, notches $f_i/10$ wide. $N = 50$: 250–3200 Hz (the speech band) evenly spaced in whole Hz (~60 Hz apart); the $Q = 10$ notches overlap, so the recovered voice sounds hollow (the bandwidth trade-off); the schematic uses ellipsis notation ($V_{k1..k3}, \dots, V_{k50}$; branches 1–3, ⋯, 50). Wire levels: voice peak 0.012, each key tone $0.9/\sqrt{N}$ (same key RMS for every $N$), random seeded phases. Key tones are exact double-precision sines looped from a 1 s buffer; one pre-settled bank (keys, wire, right-key and wrong-key notch chains) per $N$ runs all the time; choosing $N$ or the wrong key crossfades. Node 2 = the raw wire; node 3 = the same wire through Alon's exact parallel-branch circuit (`multiNotchSections`: its poles found numerically, $H(s)$ split into $N$ double-precision `IIRFilterNode` sections with a zero pair on each key), then a linear ×65 gain. Nodes 2 and 3 go to the speakers through a soft limiter (ceiling 0.95, linear below 0.85) that is after the circuit, never on the wire Alon receives. The $\lvert H(f)\rvert$ plot uses the exact parallel-branch formula (`multiNotchResponse`); the digital sections match it within 0.05 (bilinear warping) and are exactly 0 on every key. The voice is embedded as base64 in `data/audio_clips.js`. | The climax: one tone is easy to spot and doesn't mask speech, $N$ tones do, and the circuit stays linear. Embedding keeps double-click / offline use working. |
| D14 | Secret-sharing multi-tone Morse (slide 11) | Yuval plays $N = 50$ tones, 400–3400 Hz evenly spaced (whole Hz). He and Alon share $K = 4$ key indices `[4, 17, 29, 43]` (645, 1441, 2176, 3033 Hz). The word TAU (`− ·− ··−`) is sent in Morse with 120 ms elements (dot 1, dash 3, 1 off inside a letter, 3 between letters, 4 off at each end: 29 elements, 3.48 s). In every element exactly 25 tones are on: a mark has all 4 key tones + 21 random decoys; a space has 0 or 1 random key tone (50/50) + decoys to 25. So the wire's loudness is flat and, over the clip, each tone is on about half the time. Alon: 4 series-$L_iC_i$ branches in parallel from the wire to $V_{out}$, $R_L = 10\,\Omega$ to ground, each $Q = \omega_i L_i / R_L = 30$ (the requested $Q = 15$ let neighbouring decoys, 61 Hz away, through so that marks and spaces overlapped). $\lvert H\rvert = 1$ on each key; 31 of the 46 decoys are below 0.2, the worst is 0.67. Right key: every mark's output power is above every space's (≈ 2.6× on average); wrong key `[9, 22, 33, 47]`: they overlap. Audio is pre-rendered by `voices/make_morse_tones.py` (exact 8-state circuit simulation, trapezoidal rule at 32 kHz with each resonance pre-warped; 16 kHz 16-bit WAVs) and embedded as base64 in `data/morse_audio.js`. The $\binom{N}{K}$ panel (N ∈ {20, 50, 100}, K 1–12) shows brute-force time at $10^9$ keys/s and says honestly that no search is needed: a key tone is on in every mark, so watching each tone over time exposes the key. | Shows a key the spectrum doesn't reveal, with only R, L, C at the receiver, and is honest about the timing leak. |\n
## 2. Rules the project must keep

1. **Numbers match the simulator.** Physics functions must reproduce ngspice: $\lvert H(200\,\text{Hz})\rvert = 0.99945$, $\lvert H(2\,\text{kHz})\rvert = 0.99442$, $\lvert H(1\,\text{kHz})\rvert = 0$ (to $10^{-3}$). Checked by `tests/physics.test.js`.
2. **Fits without scrolling.** Every slide fits the 16:9 stage at any window size.
3. **Readable from the back row.** No text smaller than 22 px at 1920×1080 stage size.
4. **Works offline.** No network requests at runtime.
5. **Sliders can't break anything.** Inputs are clamped; every displayed number is rounded.
6. **Clicker-friendly navigation.** → / Space / PageDown = next, ← / PageUp = previous, Home / End, F = fullscreen, N = speaker notes, D = dark/light theme, `#n` in the URL opens slide *n*.
7. **4-minute budget.** 12 slides; each has speaker notes with a target time (targets currently add up to 5:10, so trim slides 9–11 if time is short).
8. **One source of truth.** Circuit values live in one object (`DEFAULTS` in `js/physics.js`).

## 3. Slide plan (target ≈ 4:00)

| # | Slide | Interactive part | Time |
|---|---|---|---|
| 1 | Title | none | 0:15 |
| 2 | The problem: Yuval, Alon, Bituach Leumi, a shared secret | none | 0:25 |
| 3 | Why Alon can't just "run the same circuit": $H^2(s) \neq 1$ | none | 0:20 |
| 4 | The circuit: two sources in series ($V_k$, $V_m$; KVL) + RLC notch | schematic | 0:30 |
| 5 | Encryption: what Bituach Leumi sees | slider $A_k$; toggle message overlay | 0:30 |
| 6 | The key: resonance and $H(f)$ | sliders $L$, $C$, $R$; live $\omega_0$, $Q$, $\Delta f$ | 0:30 |
| 7 | Decryption, and the wrong key | slider $f_k$; live leakage | 0:35 |
| 8 | Checked in ngspice: real transient + AC sweep vs. formula | hover (pre-computed simulator data) | 0:20 |
| 9 | Limitations: Bituach Leumi's spectrum, tolerances | spectrum toggle wire / output | 0:20 |
| 10 | N keys, N notches: live audio | buttons $N$ = 1, 2, 3, 4, 50 (schematic, $\lvert H(f)\rvert$ and audio follow); play buttons on $V_m$, $V_{ch}$, $V_{out}$; wrong-key toggle | 0:40 |
| 11 | Secret sharing: 50 tones on the wire, 4 carry the Morse message | play buttons (wire, Alon right key, Alon wrong key); Spectrum / Time view; $N$ ∈ {20, 50, 100} and $K$ slider for $\binom{N}{K}$; Decode Morse → English | 0:40 |
| 12 | Takeaways + thanks | none | 0:05 |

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
| `morseUnits(text, pad)` | word, off elements at each end | `[bool]` one per dot-length element (true = mark) |
| `morseDecode(units)` | `[bool]` | the letters (inverse of `morseUnits`) |
| `bpfBranches(freqs, Q, RL)` | Hz list, $Q$, Ω | `[{f0, L, C}]`: one series LC per key, $L = QR_L/\omega_0$, $C = 1/(\omega_0^2 L)$ |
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
| `Deck.init({onEnter})` | callback `(slideIndex) => void` | sets up keys, scaling, hash routing |
| `Deck.go(i)` / `Deck.next()` / `Deck.prev()` | slide index | changes slide |

### `js/main.js`

| Function | Inputs | Output |
|---|---|---|
| `bindSlider(id, {format, onInput})` | slider element id | wires value readout + callback |
| `setupNKeySlide()` · `setupEncryptSlide()` · `setupKeySlide()` · `setupDecryptSlide()` · `setupSpiceSlide()` · `setupSpectrumSlide()` | none | builds that slide's plots and controls |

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
| script (run once, standard library only) | constants mirroring `DEFAULTS.morseShare` | `voices/morse_50_wire.wav`, `voices/morse_alon_correct.wav`, `voices/morse_alon_wrong.wav` (16 kHz, 16-bit) + `data/morse_audio.js` defining `window.MORSE_AUDIO = {wire, correct, wrong (base64 WAVs), morseText, decodedText, letters, freqs, keys, wrongKeys, Q, RL, dot, rate, units, schedule, env:{dt, wire, correct, wrong}, wavGain}` |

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
