# Project brief: "Hiding a message inside a tone" (notch-filter encryption)

You are joining an existing project. This brief explains what it is, how it is built, every design decision made so far and why, and what is still open. Read it fully before suggesting changes.

---

## 1. What the project is

- **Course:** Linear Circuits and Systems, Tel Aviv University. Group project, **4-minute talk** (live, with a projector and room speakers).
- **Deliverable:** an interactive 16:9 slide deck that runs in a browser (`index.html`), with live simulators and a live audio demo.
- **Idea ("symmetric encryption with a linear circuit"):**
  - **Yuval** (sender, orange) adds a loud *key* tone to the message. The sources are in series, so KVL adds them.
  - **Bituach Leumi** (eavesdropper, purple; the name is a joke on Israel's National Insurance Institute) probes the wire and hears only the masked signal.
  - **Alon** (receiver, green) removes the key with a passive **RLC notch filter** tuned exactly to the key frequency. The shared secret (the "key") is the frequency.
- **Hard constraint:** only voltage sources, R, L and C. **No op-amps, transistors or other active parts**, so everything is linear (the course's scope).
- **Repo:** `github.com/itamarsha27/symmetric-encryption-circuits`, working branch **`yoav-work-on-simulation`** (pushed). `main` is the default branch. No pull request has been opened yet.

## 2. The physics (single source of truth: `DEFAULTS` in `js/physics.js`)

**Single-notch circuit (slides 2–9):** series R, then the output is taken across a series L–C branch to ground.

$$H(s)=\frac{s^2LC+1}{s^2LC+sRC+1},\quad \omega_0=\frac{1}{\sqrt{LC}},\quad Q=\frac{1}{R}\sqrt{\frac{L}{C}},\quad \Delta f=\frac{R}{2\pi L}$$

- Values: L = 10 mH, C = 2.533 µF, R = 10 Ω, so f0 = 1 kHz and Q ≈ 6.28. These match the Qucs-S/ngspice schematic in `simulation/`.
- Signals:
  - Message source **V_m** = 1 V at 200 Hz + 1 V at 2 kHz, as a single source.
  - Key source **V_k** = 10 V at 1 kHz.
  - The two are drawn as two sources in series.
- Reference numbers that must hold (checked by tests): |H(200 Hz)| = 0.99945, |H(2 kHz)| = 0.99442, |H(1 kHz)| = 0.
- The simulator shows the exact **steady-state** phasor solution. Sources are sines, like SPICE `SIN()`. The start-up transient appears only on the ngspice slide.
- The equations use angular frequency ω (the course notation). The UI shows both Hz and rad/s.

**N-key circuit (slide 10, the live audio demo):**
- Yuval puts N key tones in series with his recorded voice.
- Alon uses R in series, then **N series-LC branches in parallel** to ground, one per key. The output is taken across the branches.
- Formula: $X_p = 1/\sum(1/X_i)$ and $H = jX_p/(R+jX_p)$. There is a zero at every key frequency.
- **Foster's reactance theorem:** between any two zeros there is a parallel resonance where |H| = 1. This matters a lot at N = 50 (see §5).
- Branch design: every branch has **Q = ω_i·L_i/R = 10**, with R = 10 Ω, L_i = Q·R/ω_i and C_i = 1/(Q·R·ω_i). So each notch is about f_i/10 wide.

## 3. Slides (12 total, speaker notes in `<aside class="notes">`, target times add up to 5:10)

| # | Slide | Interactive part |
|---|---|---|
| 1 | Title | animated waveform |
| 2 | The problem: Yuval, Alon, Bituach Leumi, a shared secret | none |
| 3 | Why Alon can't run "the same circuit twice": H²(s) ≠ 1 | none |
| 4 | The circuit: "Two sources in series, then an RLC notch" (V_k 1 kHz·10 V, V_m 200 Hz + 2 kHz) | schematic |
| 5 | Encryption: what Bituach Leumi sees | key-amplitude slider, message overlay |
| 6 | The key: resonance and \|H(f)\| | L, C, R sliders; live ω0, Q, Δf |
| 7 | Decryption and the wrong key | key-frequency slider, live leakage |
| 8 | Checked in ngspice: real transient + AC sweep vs. the formula | hover over precomputed simulator data |
| 9 | Limitations: Bituach Leumi's spectrum, component tolerances | wire/output spectrum toggle |
| 10 | **N keys, N notches: live audio** (headline "One tone can't hide a voice. N tones can.") | N buttons, play buttons on 3 nodes, wrong-key toggle |
| 11 | **Secret sharing: multi-tone Morse** ("50 tones on the wire, 4 of them carry the message"): 25 of 50 tones on per 120 ms element, all 4 secret key tones on in a mark, at most 1 in a space; Alon = 4 parallel series-LC band-passes ($Q = 30$) into $R_L$; pre-rendered WAVs; honest note that timing correlation exposes the key | play wire / right key / wrong key; Spectrum or Time view; $\binom{N}{K}$ with $N$ ∈ {20, 50, 100}, $K$ 1–12; Decode Morse → English |
| 12 | Takeaways | none |

Navigation:
- Arrow keys / Space / PageUp/Down, Home/End.
- F = fullscreen, N = notes overlay, P = presenter window with timer, D = dark/light theme.
- `#n` in the URL opens slide n.
- On slide 10, number keys 1–4 set N and **5 sets N = 50**.

## 4. Tech stack and files

- Plain HTML + CSS + vanilla JS with classic `<script>` tags and **no build step**. It must work by double-clicking `index.html`, **offline** (no network at runtime), and on GitHub Pages.
- KaTeX is vendored in `vendor/katex/`. The charts use the project's own canvas plotter, not a chart library.
- Data is shipped as `.js` files (not JSON + `fetch`) because `fetch()` is blocked on `file://`.

```
index.html            all slide text + speaker notes
css/style.css         theme (light/dark), 16:9 stage (1920×1080, scaled to fit)
js/physics.js         all circuit math + DEFAULTS (global Physics; also loads in Node via module.exports)
js/plot.js            canvas plotter (global Plot: setSeries, setStems, setMarkers, setAxes)
js/deck.js            slide navigation (global Deck: init({onEnter}), go/next/prev, presenter window)
js/schematic.js       SVG schematic for slide 10 (global NKeySchematic.render)
js/audio.js           Web Audio engine for slide 10 (global CircuitAudio)
js/main.js            wires every slide to physics + plots + audio
data/ngspice_results.js   window.NGSPICE = {source, tran, ac} (from simulation/export_results.py)
data/audio_clips.js       window.AUDIO_CLIPS = {voiceFile, voice: <base64 WAV>} (~680 KB)
data/morse_audio.js       window.MORSE_AUDIO = {wire, correct, wrong: <base64 WAV>, schedule, env, ...} (~440 KB)
voices/               the recorded voice WAV (24 kHz mono, 10.9 s), key_tone.wav (1 kHz, 44.1 kHz, same length), make_key_tone.py,
                      morse_50_wire.wav, morse_alon_correct.wav, morse_alon_wrong.wav (16 kHz, 3.48 s), make_morse_tones.py
simulation/           Qucs-S schematic, ngspice netlists, export script
tests/physics.test.js assertions vs. ngspice numbers + the N-key circuit (110 checks, all passing)
CONTRACT.md           decisions table (D1–D13), rules, function interfaces; update it with any interface change
README.md             how to run, present and edit
```

**Rules in CONTRACT.md:**
- Numbers must match the simulator.
- Every slide fits without scrolling.
- No text smaller than 22 px at 1920×1080.
- Works offline.
- Sliders are clamped and every displayed number is rounded.
- Navigation must work with a presentation clicker.
- 12 slides at about 4 minutes.
- One source of truth for values (`DEFAULTS`).

## 5. Slide 10 in depth (most of the recent work)

### What the audience sees and hears

**Schematic:**
- Yuval's side: N key sources plus the voice source in series.
- Bituach Leumi's probe on the wire.
- Alon's side: R, then N parallel LC branches.
- For **N = 50** it switches to textbook ellipsis notation: V_k1, V_k2, V_k3, a dashed ⋮ ("46 more key sources"), then V_k50. On Alon's side: branches 1–3, a fading ⋯ ("46 more"), then branch 50.

**Three play buttons on the schematic nodes:**
1. **1 · Yuval (V_m):** the clean voice, played through the same ×65 gain as node 3 so the two are equally loud.
2. **2 · Bituach Leumi (V_ch):** the raw wire = voice + key tones, **no filtering**.
3. **3 · Alon (V_out):** the **same** wire through Alon's circuit, then a linear ×65 gain.

**Other controls and displays:**
- N selector buttons `1 | 2 | 3 | 4 | 50`.
- A live |H(f)| plot (log axis, 100–5000 Hz) with stems at the key frequencies.
- Readouts: the key frequencies, each tone's amplitude, and "key left at Alon" (the RMS fraction of the key that gets through).
- A **Wrong key** toggle that detunes all of Alon's branches by 1%.

### Current values (`DEFAULTS.multiKey` in `js/physics.js`)

| Item | Value |
|---|---|
| N choices | 1, 2, 3, 4, 50 |
| Keys for N = 1–4 | first N of **350, 750, 1350, 2200 Hz** |
| Keys for N = 50 | **250–3200 Hz** (the speech band), evenly spaced and rounded to whole Hz (60–61 Hz apart) |
| Voice on the wire | peak **0.012 V** (38 dB below the key) |
| Each key tone | **0.9/√N V**, so the key's RMS on the wire (0.64) is the same for every N |
| Key phases | random but seeded, so the tones never line up into spikes |
| Alon's makeup gain | **×65** (recovered voice peak ≈ 0.78) |
| Branch Q | **10** for every branch, R = 10 Ω |
| Wrong key | detune 1% |
| Speaker protection | soft limiter, ceiling 0.95, exactly linear below 0.85 |

### Audio engine design (`js/audio.js`) and why it is built this way

- **One "bank" per N, all running at once.** Each bank holds its own key tones, its own wire and two filter chains: right key and wrong key. Choosing N or toggling the wrong key just crossfades (0.25 s). This avoids filter-settling transients, which the ×65 gain would make audible.
- **All three nodes run at once.** A click only picks which one is audible, so you can jump between nodes without losing the playback position.
- **Key tones are exact sines.**
  - They are computed in JavaScript in double precision and looped from a 1-second buffer. Whole-Hz frequencies make the loop seamless.
  - *Why:* Web Audio `OscillatorNode` sines are table-based and leave a residue about 84 dB below the key, which ×65 made audible as a hum.
- **Alon's circuit is played exactly, not approximated by independent notches.**
  - `Physics.multiNotchSections(R, branches, fs)` finds all 2N poles of the parallel-branch H(s) with the **Aberth–Ehrlich** method. A one-root-at-a-time Newton search with deflation failed at N = 50.
  - It then splits H(s) into N second-order sections, each with one zero pair on a key frequency.
  - Each section goes through the bilinear transform with pre-warped branch frequencies, so the digital zeros sit *exactly* on the keys.
  - Each section runs as a double-precision `IIRFilterNode`.
  - *Why exact:* with Q = 10 at N = 50 the notches overlap. A chain of independent notches multiplies their attenuations and wipes out the 1–3 kHz band: −34 dB halfway between notches near 1.8 kHz, so the voice would be muffled and probably unintelligible. The real parallel circuit climbs back to |H| = 1 between notches, a comb, which sounds hollow but stays understandable. That is the trade-off the demo is meant to show.
  - *Why IIRFilterNode:* 50 chained `BiquadFilterNode`s leave a rounding residue about 32 dB under the voice after ×65. IIR sections reduced it about 400×.
- **The speaker limiter is after the circuit, never on the wire.** Clipping the wire would create new frequencies that no notch can remove. The limiter only tames node 2 (the loud wire) and the wrong key at node 3.
- **Start-up:**
  - The graph is "warmed up" when the slide is entered (`prepare()`), if the user has already interacted with the page.
  - The first click waits until 1.5 s of audio time has passed, so all filters are settled.
  - The audio context is suspended when idle and stopped when leaving the slide.
- **API:**
  - `new CircuitAudio({sets:[{N,freqs,amp,R,right,wrong}], voicePeak, outGain, ceiling})`
  - `toggle(node)`, `prepare()`, `setActive(index)`, `setWrong(on)`, `setLoop(on)`, `stop()`
  - `onState({node, loading, error})`

### Measured results (offline renders of the real engine at 48 kHz, after settling)

| | N = 1 | N = 4 | N = 50 |
|---|---|---|---|
| Recovered voice level vs. clean voice | −0.2 dB | −0.5 dB | −5 dB |
| Waveform match with the clean voice (correlation) | 0.975 (clear) | 0.944 | 0.56 (hollow / comb) |
| Key left at Alon after ×65 | 0 | 0 | < 0.0001 |
| Wrong key at node 3 | very loud (limited at 0.95) | same | same |
| "Key left" readout with the wrong key | 20% | n/a | 35% |

Digital sections vs. exact circuit formula: they match within 0.05 (because of bilinear warping), are exactly 0 at every key, and all poles are stable. Tested at 44.1 kHz and 48 kHz.

## 6. Physics API (`js/physics.js`)

| Function | Purpose |
|---|---|
| `resonantFrequency`, `qualityFactor`, `notchBandwidth`, `notchResponse(f,R,L,C)` | single-notch math |
| `signalAt`, `channelWave`, `bobWave`, `bodeCurve`, `leakage`, `linspace`, `logspace` | waveforms and sweeps for slides 1–9 |
| `multiKeySet(N)` | `{N, freqs, amp, R, Q}` for N ∈ {1,2,3,4,50} |
| `multiNotchBranches(freqs, R, Q, detune)` | `[{L, C, f0}]`, one branch per key (L = QR/ω0, C = 1/(QRω0)) |
| `multiNotchResponse(f, R, branches)` | exact \|H\| and phase of R + parallel branches |
| `multiBodeCurve(R, branches, fMin, fMax, n)` | log sweep with every notch sampled exactly |
| `multiNotchSections(R, branches, fs)` | the exact circuit as N digital biquad sections `[{b, a}]` |
| `sectionsResponse(sections, f, fs)` | \|H\| of those sections (for checks) |

## 7. How it is run and verified

- **To present:** double-click `index.html`. If the browser pane can't open `file://`, serve the folder locally instead, e.g. `python -m http.server 8765` and open `http://127.0.0.1:8765/index.html#10`.
- **Tests:** `node tests/physics.test.js`. Node is not installed on the dev machine, so the tests were run in the browser with a small `require` shim. There are 110 checks, all passing.
- **Audio checks** were done with `OfflineAudioContext` renders of the real `CircuitAudio` graph: wire peak/RMS, voice RMS at each node, key residue, wrong-key level, and cascade vs. exact |H|.
- **Layout** was checked by screenshots at a 1280×720 viewport, with no console errors.

## 8. History (commits on `yoav-work-on-simulation`)

1. `1330b7e` Interactive presentation: notch-filter encryption
2. `a373c4c` Show ω = 2πf on slides 2, 4, 5, 6, 7
3. `789edc3` Slide 8: real ngspice results (start-up transient + AC sweep vs. formula)
4. `2463ac5` Multi-tone audio demo slide; cast renamed to Yuval, Alon, Bituach Leumi
5. `f98dec5` Slide 4 with two series sources; slide 10 with N = 1, 2, 3, 4, 50, ellipsis schematic, pre-settled banks
6. `1acb80f` Q = 10 notches; exact parallel-circuit audio; plus the masking levels (voice 0.012, keys 0.9/√N over 250–3200 Hz, ×65)

## 9. Known weaknesses and open questions

- **Security is weak by design.** A fixed-tone key shows up as obvious spikes on a spectrum analyzer, and an LTI system cannot hide which frequencies are present. Slide 9 admits this, but the slide 10 climax does not address it.
- **Masking is mostly loudness.** The voice is 38 dB below the key, so even N = 1 hides a lot. That weakens the "one tone can't hide a voice" contrast.
- **The ×65 gain and the limiter are not passive parts.** The slide says so in small print: the circuit itself is passive and linear, and the gain/limiter are "listening equipment".
- **Slide 10 is dense for its 40 s:** schematic, plot, 3 nodes, 5 N buttons and a wrong-key toggle.
- **With Q = 10 the wrong key only lets 20–35% of the key through** (it used to be about 97% with very sharp notches). It is still loud after ×65.
- **The total talk time is 5:10** against a 4:00 budget.

## 10. Ideas proposed but not built yet

1. **Bituach Leumi wins:** a live FFT of the wire. The audience clicks the spikes to place notches and recovers the voice. The lesson: sines are eigenfunctions of LTI systems, so a linear system can't hide frequency content, and real encryption must break linearity or time-invariance. A teaser: a frequency-hopping key defeats her fixed notches. *(Top recommendation.)*
2. **The s-plane as a rubber sheet:** a 3D |H(s)| surface with zeros as holes on the jω axis and poles between them (Foster). |H(jω)| is the slice along the axis. A Q slider moves the poles.
3. **Ring the filter like a bell:** play Alon's impulse response. N = 1 is a single ping, N = 50 is a 50-note chord. The Q slider shows that ring time × bandwidth ≈ constant.
4. **A live microphone:** encrypt and decrypt a volunteer's 3-second recording. Engaging, but risky (feedback, room noise).
5. **A one-line real-world hook:** 50 Hz hum notches in ECG/audio, tuned mass dampers.

## 11. Guidance for whoever continues

- Keep the circuit passive and linear. Put every value in `DEFAULTS` and update `CONTRACT.md` and `README.md` when an interface or value changes.
- Keep it offline-safe: no CDN, no `fetch` of local files. Ship data as `.js`.
- Slide text lives only in `index.html`, so it is easy to translate. The team may switch to Hebrew later.
- Anything audio-related must be checked numerically (offline render), not just by ear. The ×65 gain makes tiny numerical errors audible.
- Commit messages end with a `Co-Authored-By:` attribution line when an AI assistant made the change.
