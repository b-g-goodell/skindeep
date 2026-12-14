#!/usr/bin/env python3
# Derive the Home aquarium's sound bed, a softly gurgling sponge filter,
# from CC0 recordings on freesound.org: a fish tank filter's outflow over
# the room tone of a tank, two faint drips, a soft low-pass, and a loop
# that crossfades its tail into its head. Each source is the sound's
# public preview, fetched by a plain GET into one directory under its own
# file name:
#
#   curl -sS -O --output-dir DIR URL            (for each URL in SOURCES)
#   python3 scripts/art/aquarium-sound.py DIR   (from the repository root)
#
# Needs python3 with numpy and scipy, and ffmpeg with libvorbis. The
# output is 44.1 kHz mono Ogg Vorbis, RMS -37 dBFS, peak at most -18
# dBFS, played by app/viz/aquarium-sound.js at a quarter of that.
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d

OUT = 'app/viz/aquarium-sound.ogg'
SR = 44100
CEILING = -18.0

# freesound id: preview URL. Authors and licenses are in ASSETS.json.
SOURCES = {
    668617: 'https://cdn.freesound.org/previews/668/668617_9845280-hq.ogg',
    451065: 'https://cdn.freesound.org/previews/451/451065_612689-hq.ogg',
    273870: 'https://cdn.freesound.org/previews/273/273870_1031833-hq.ogg',
}

# The loop and its seam, in seconds: 451065 lasts 31.9 s.
LOOP = 30.0
SEAM = 1.8


def load(sid, a=0.0, n=None):
    # n samples of source sid from a seconds, or all of it.
    src = os.path.join(sys.argv[1], os.path.basename(SOURCES[sid]))
    raw = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', str(SR),
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    i = int(round(a * SR))
    return x[i:None if n is None else i + n].copy()


def db(v):
    return 20 * np.log10(max(v, 1e-12))


def rms(x):
    return np.sqrt(np.mean(x ** 2))


def limit(x, ceiling_db=CEILING, look=0.006):
    # Look-ahead peak limiter, as scripts/art/sounds.py's.
    c = 10 ** (ceiling_db / 20)
    n = int(look * SR)
    g = np.minimum(1.0, c / np.maximum(maximum_filter1d(np.abs(x), 2 * n + 1), 1e-12))
    g = uniform_filter1d(minimum_filter1d(g, 2 * n + 1), n + 1)
    return np.clip(x * g, -c, c), db(np.min(g))


def bed():
    # 668617: a fish tank filter, from 1 s. 451065: the room tone of a
    # tank with its water running, 9.4 dB under it. 273870: one water drop,
    # at 9 s and at 21 s, 35 and 37 dB under the filter. The gains are the
    # owner's softened demo of 2026-12-14, recovered by least squares.
    n = int(round((LOOP + SEAM) * SR))
    x = load(668617, 1.0, n) + 0.3386 * load(451065, 0.0, n)
    drop = load(273870)
    for t, g in ((9.0, 0.0173), (21.0, 0.0141)):
        i = int(round(t * SR))
        x[i:i + len(drop)] += g * drop
    assert len(x) == n
    # Soft: a first-order low-pass at 1.6 kHz run forward and back, -6 dB
    # at 1.6 kHz and 12 dB an octave above, as the demo's softening.
    x = signal.sosfiltfilt(signal.butter(1, 1600, btype='low', fs=SR, output='sos'), x)
    # The last SEAM s crossfade into the head at equal power, so the loop
    # has no seam.
    L, X = int(round(LOOP * SR)), int(round(SEAM * SR))
    loop = x[:L].copy()
    w = np.linspace(0, np.pi / 2, X)
    loop[:X] = x[:X] * np.sin(w) + x[L:L + X] * np.cos(w)
    loop -= np.mean(loop)
    loop *= 10 ** (-37.0 / 20) / rms(loop)
    return limit(loop)


def save(x, gr):
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 'bed.wav')
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(SR),
                        '-c:a', 'libvorbis', '-q:a', '3', OUT], check=True)
    print(f'{OUT} {len(x) / SR:.2f} s  rms {db(rms(x)):.1f}  peak {db(np.max(np.abs(x))):.1f}  limited {gr:.1f} dB  '
          f'{os.path.getsize(OUT)} bytes')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: python3 scripts/art/aquarium-sound.py DIR (the fetched previews)')
    save(*bed())
