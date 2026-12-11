"""Generate the audio for station 6 (secret-sharing multi-tone Morse: the message LIMP).

Usage:  python voices/make_morse_tones.py
Output: voices/morse_50_wire.wav       the wire: 50 tones switching every Morse element (what Bituach Leumi hears)
        voices/morse_alon_correct.wav  the wire through Alon's bank of 4 series-LC band-pass branches into R_L (right key)
        voices/morse_alon_wrong.wav    the same bank tuned to 4 wrong frequencies
        data/morse_audio.js            the three WAVs as base64 + the schedule and envelopes the slide plots
                                       (browsers block fetch() on file://, so the slide loads this with <script>)

Scheme (parameters must match DEFAULTS.morseShare in js/physics.js; tests/physics.test.js checks this):
  N = 50 tones, 400-3400 Hz evenly spaced (whole Hz). Yuval and Alon share K = 4 key indices.
  Every Morse element (dot length) exactly 25 tones are on:
    mark  -> all 4 key tones + 21 random decoys
    space -> 0 or 1 random key tone (50/50) + decoys to make 25
  Alon: K parallel series-LC branches from the wire to the output node, load R_L to ground,
  every branch has the same L = 100 mH (C_i = 1 / (w_i^2 L)), so every band-pass has the same bandwidth
  df = R_L / (2 pi L) = 15.9 Hz (well under the 61 Hz tone spacing) and the same time constant tau = 2 L / R_L = 20 ms,
  far shorter than one 150 ms element: each dot and dash rings up and decays fully (ZSR + ZIR). Only R, L, C:
  no detector, rectifier or threshold. Simulated exactly as an 8-state linear circuit
  (trapezoidal rule at 2x the WAV rate, each resonance pre-warped so it lands exactly on its key).
Standard library only.
"""
import base64, json, math, pathlib, random, struct, wave

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent

N, F_MIN, F_MAX = 50, 400, 3400
KEYS = [4, 17, 29, 43]
WRONG = [9, 21, 24, 35]          # 951, 1686, 1869, 2543 Hz: >= 245 Hz from every key; on this schedule never all off or all on, uncorrelated with LIMP (see tests)
LB, RL = 0.1, 10.0               # inductance of every branch [H], load resistor [ohm]: df = RL/(2 pi LB), tau = 2 LB/RL
DOT = 0.15                       # s per Morse element (dot = 150 ms, dash = 450 ms): 7.5 tau, so the filters settle
TEXT = "LIMP"
PAD = 2                          # elements of "space" before and after the message
TONES_ON, MARK_DECOYS = 25, 21   # tones on per element; decoys on during a mark
P_SPACE_KEY = 0.5                # chance that one random key tone is on during a space
AMP = 1.0                        # V per tone on the wire
RAMP = 0.005                     # s raised-cosine switching ramp (no clicks)
RATE, OVER = 16000, 2            # WAV rate; simulation runs at RATE * OVER
SEED = 20261203
PEAK = 0.8                       # WAV peak after normalization
FRAME = 0.01                     # s, envelope frames for the plot

MORSE = {"A": ".-", "B": "-...", "C": "-.-.", "D": "-..", "E": ".", "F": "..-.", "G": "--.", "H": "....",
         "I": "..", "J": ".---", "K": "-.-", "L": ".-..", "M": "--", "N": "-.", "O": "---", "P": ".--.",
         "Q": "--.-", "R": ".-.", "S": "...", "T": "-", "U": "..-", "V": "...-", "W": ".--", "X": "-..-",
         "Y": "-.--", "Z": "--.."}

freqs = [round(F_MIN + i * (F_MAX - F_MIN) / (N - 1)) for i in range(N)]


def morse_units(text):
    """One boolean per dot-length element: dot = 1 on, dash = 3 on, 1 off inside a letter, 3 off between letters,
       7 off between words."""
    u = [False] * PAD
    for wi, word in enumerate(text.split()):
        if wi:
            u += [False] * 7
        for li, ch in enumerate(word):
            if li:
                u += [False] * 3
            u += letter_units(ch)
    return u + [False] * PAD


def letter_units(ch):
    """Dot = 1 on, dash = 3 on, 1 off between the symbols of one letter."""
    u = []
    for si, sym in enumerate(MORSE[ch]):
        if si:
            u.append(False)
        u += [True] * (1 if sym == "." else 3)
    return u


units = morse_units(TEXT)
rng = random.Random(SEED)
decoys = [i for i in range(N) if i not in KEYS]
schedule = []
for mark in units:
    on = set(KEYS) if mark else ({rng.choice(KEYS)} if rng.random() < P_SPACE_KEY else set())
    on |= set(rng.sample(decoys, TONES_ON - len(on)))
    schedule.append(on)
phases = [rng.uniform(0, 2 * math.pi) for _ in range(N)]

fs = RATE * OVER
n = round(len(units) * DOT * fs)
per = DOT * fs                    # samples per element
half = RAMP * fs / 2


def envelope(i):
    """Per-sample gate of tone i: on/off per element, raised-cosine ramps centred on element boundaries."""
    st = [i in s for s in schedule]
    env = [0.0] * n
    for k in range(n):
        u = min(len(st) - 1, int(k / per))
        v = 1.0 if st[u] else 0.0
        b0, b1 = u * per, (u + 1) * per          # nearest boundary blends with the neighbour element
        if u > 0 and k - b0 < half and st[u - 1] != st[u]:
            x = 0.5 + (k - b0) / (2 * half)
            v = (1 - 0.5 * (1 + math.cos(math.pi * x))) if st[u] else 0.5 * (1 + math.cos(math.pi * x))
        elif u < len(st) - 1 and b1 - k < half and st[u + 1] != st[u]:
            x = 0.5 - (b1 - k) / (2 * half)
            v = 0.5 * (1 + math.cos(math.pi * x)) if st[u] else 1 - 0.5 * (1 + math.cos(math.pi * x))
        env[k] = v
    return env


print(f"{len(units)} elements x {DOT * 1000:.0f} ms = {len(units) * DOT:.2f} s; synthesizing {N} tones at {fs} Hz ...")
wire = [0.0] * n
for i, f in enumerate(freqs):
    env = envelope(i)
    w, ph = 2 * math.pi * f / fs, phases[i]
    for k in range(n):
        if env[k]:
            wire[k] += AMP * env[k] * math.sin(w * k + ph)


def solve(A, B):
    """Gauss-Jordan: returns A^-1 B for square A (lists), B a matrix."""
    m = len(A)
    M = [list(A[r]) + list(B[r]) for r in range(m)]
    for c in range(m):
        p = max(range(c, m), key=lambda r: abs(M[r][c]))
        M[c], M[p] = M[p], M[c]
        pv = M[c][c]
        M[c] = [x / pv for x in M[c]]
        for r in range(m):
            if r != c and M[r][c]:
                fct = M[r][c]
                M[r] = [x - fct * y for x, y in zip(M[r], M[c])]
    return [row[m:] for row in M]


def bank(x, keys):
    """Alon's circuit. States per branch j: inductor current i_j, capacitor voltage v_j.
       L_j di_j/dt = x - v_j - R_L * sum(i);  C_j dv_j/dt = i_j;  V_out = R_L * sum(i)."""
    h = 1 / fs
    K = len(keys)
    LC = []
    for k in keys:
        wa = 2 / h * math.tan(math.pi * freqs[k] / fs)   # pre-warp: digital resonance exactly on the key
        L = LB
        LC.append((L, 1 / (wa * wa * L)))
    m = 2 * K
    A = [[0.0] * m for _ in range(m)]
    Bv = [0.0] * m
    for j, (L, C) in enumerate(LC):
        for jj in range(K):
            A[2 * j][2 * jj] -= RL / L
        A[2 * j][2 * j + 1] -= 1 / L
        A[2 * j + 1][2 * j] = 1 / C
        Bv[2 * j] = 1 / L
    I = [[1.0 if r == c else 0.0 for c in range(m)] for r in range(m)]
    Am = [[I[r][c] - h / 2 * A[r][c] for c in range(m)] for r in range(m)]
    Ap = [[I[r][c] + h / 2 * A[r][c] for c in range(m)] for r in range(m)]
    Mx = solve(Am, Ap)
    G = [g[0] for g in solve(Am, [[h / 2 * b] for b in Bv])]
    s = [0.0] * m
    out = [0.0] * len(x)
    prev = 0.0
    for k, xk in enumerate(x):
        u = prev + xk
        s = [sum(Mx[r][c] * s[c] for c in range(m)) + G[r] * u for r in range(m)]
        out[k] = RL * sum(s[0::2])
        prev = xk
    return out


print("simulating Alon's bank (right key) ...")
correct = bank(wire, KEYS)
print("simulating Alon's bank (wrong key) ...")
wrong = bank(wire, WRONG)


def frames_rms(x):
    L = round(FRAME * fs)
    return [round(math.sqrt(sum(v * v for v in x[a:a + L]) / L), 4) for a in range(0, len(x) - L + 1, L)]


def write_wav(path, x, gain):
    edge = round(0.01 * RATE)
    y = x[::OVER]
    data = bytearray()
    for k, v in enumerate(y):
        e = min(1.0, k / edge, (len(y) - 1 - k) / edge)
        data += struct.pack("<h", max(-32767, min(32767, round(32767 * gain * e * v))))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(bytes(data))
    return path.read_bytes()


g_wire = PEAK / max(abs(v) for v in wire)
g_alon = PEAK / max(max(abs(v) for v in correct), max(abs(v) for v in wrong))   # same gain: fair comparison
files = {
    "wire": write_wav(HERE / "morse_50_wire.wav", wire, g_wire),
    "correct": write_wav(HERE / "morse_alon_correct.wav", correct, g_alon),
    "wrong": write_wav(HERE / "morse_alon_wrong.wav", wrong, g_alon),
}

def pretty(code):
    return code.replace("-", "−").replace(".", "·")


ascii_code = " / ".join(" ".join(MORSE[c] for c in w) for w in TEXT.split())   # .- -.-. - / .... ..- .-. -
code = pretty(ascii_code)
data = {
    "wire": base64.b64encode(files["wire"]).decode("ascii"),
    "correct": base64.b64encode(files["correct"]).decode("ascii"),
    "wrong": base64.b64encode(files["wrong"]).decode("ascii"),
    "morseText": code,
    "decodedText": TEXT,
    "morseAscii": ascii_code,
    "letters": [{"code": "/", "letter": " "} if c == " " else {"code": pretty(MORSE[c]), "letter": c} for c in TEXT],
    "freqs": freqs, "keys": KEYS, "wrongKeys": WRONG, "L": LB, "RL": RL, "dot": DOT, "rate": RATE,
    "units": "".join("1" if u else "0" for u in units),
    "schedule": ["".join("1" if i in s else "0" for i in range(N)) for s in schedule],
    "env": {"dt": FRAME, "wire": frames_rms(wire), "correct": frames_rms(correct), "wrong": frames_rms(wrong)},
    "wavGain": {"wire": round(g_wire, 6), "alon": round(g_alon, 6)},
}
js = ROOT / "data" / "morse_audio.js"
js.write_text("// Generated by voices/make_morse_tones.py: do not edit by hand.\nwindow.MORSE_AUDIO = "
              + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n"
              "if (typeof module !== 'undefined' && module.exports) module.exports = window.MORSE_AUDIO;\n",
              encoding="utf-8")


def mean(xs):
    return sum(xs) / len(xs)


fr_per_unit = DOT / FRAME
mk = [v for k, v in enumerate(data["env"]["correct"]) if units[min(len(units) - 1, int(k / fr_per_unit))]]
sp = [v for k, v in enumerate(data["env"]["correct"]) if not units[min(len(units) - 1, int(k / fr_per_unit))]]
print(f"wire RMS {mean(data['env']['wire']):.2f} V | Alon right key: marks {mean(mk):.2f} V, spaces {mean(sp):.2f} V")
for name in files:
    print(f"wrote voices/{ {'wire': 'morse_50_wire', 'correct': 'morse_alon_correct', 'wrong': 'morse_alon_wrong'}[name]}.wav ({len(files[name]) // 1024} KB)")
print(f"wrote {js.relative_to(ROOT)} ({js.stat().st_size // 1024} KB)")
