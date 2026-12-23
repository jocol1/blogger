"""Synthesizes the death scene's soundtrack. Nothing is sampled; every sound is made here.

    python sound.py <out.wav> [lunge|ceiling|behind]
"""
import math
import random
import struct
import sys
import wave

RATE, LENGTH = 32000, 6.6
mix = [0.0] * int(RATE * LENGTH)
rng = random.Random(7)


def add(start, seconds, voice, gain=1.0, attack=0.005, release=0.05):
    first, count = int(start * RATE), int(seconds * RATE)
    for i in range(count):
        if first + i >= len(mix):
            break
        t = i / RATE
        envelope = min(1.0, t / attack if attack else 1.0, (seconds - t) / release if release else 1.0)
        mix[first + i] += voice(t) * gain * max(0.0, envelope)


def tone(freq, shape='sine', bend=0.0, wobble=0.0, rate=0.0):
    phase = [0.0]

    def voice(t):
        f = freq * (1 + bend * t) * (1 + wobble * math.sin(math.tau * rate * t))
        phase[0] = (phase[0] + f / RATE) % 1.0
        if shape == 'saw':
            return 2 * phase[0] - 1
        if shape == 'square':
            return 1.0 if phase[0] < 0.5 else -1.0
        return math.sin(math.tau * phase[0])
    return voice


def noise(smooth=0.0):
    last = [0.0]

    def voice(_t):
        last[0] = last[0] * smooth + rng.uniform(-1, 1) * (1 - smooth)
        return last[0] * (1 + smooth * 3)
    return voice


# 0.0 the motor runs, then dies under you
add(0.0, 0.85, tone(62, 'saw', bend=-0.45), 0.10, release=0.3)
add(0.0, 0.85, tone(124, bend=-0.45), 0.10, release=0.3)
add(0.0, 1.5, noise(0.97), 0.05)
# a single breath that is not yours
add(0.95, 0.5, noise(0.86), 0.10, attack=0.25, release=0.2)
# 1.5 the lamp clacks off, stutters
for at in (1.5, 1.66, 1.71, 2.0):
    add(at, 0.03, noise(0.1), 0.45, release=0.02)
    add(at, 0.09, tone(1800, bend=-6), 0.12)
add(2.0, 1.1, tone(100, 'square'), 0.025)
# 2.18 vertebrae
for at in (2.18, 2.45, 2.68, 2.9):
    for k in range(5):
        when = at + k * 0.016 + rng.uniform(0, 0.008)
        add(when, 0.016, noise(0.35), 0.75 - k * 0.09, attack=0.001, release=0.012)
        add(when, 0.04, tone(rng.uniform(170, 320), bend=-9), 0.3, attack=0.001, release=0.03)
# 3.1 nothing at all, then the scream and the hit. It lands when the picture does.
style = sys.argv[2] if len(sys.argv) > 2 else 'lunge'
hit = {'lunge': 3.35, 'ceiling': 3.35, 'behind': 4.0}[style]
if style == 'ceiling':
    for k in range(14):
        add(3.4 + k * 0.035, 0.02, noise(0.2), 0.5, attack=0.001, release=0.015)
if style == 'behind':
    add(3.45, 0.5, noise(0.93), 0.16, attack=0.2, release=0.2)
add(hit, 0.5, tone(55, bend=-0.9), 0.95, attack=0.002, release=0.3)
for base, gain in ((720, 0.22), (1013, 0.20), (1530, 0.15), (2290, 0.10), (386, 0.22)):
    add(hit, 1.3, tone(base, 'saw', bend=-0.16, wobble=0.07, rate=rng.uniform(17, 29)), gain, attack=0.012, release=0.35)
add(hit, 1.3, noise(0.25), 0.34, attack=0.01, release=0.4)
# 4.6 your head meets the floor; you are dragged
add(4.6, 0.35, tone(92, bend=-2.2), 0.9, attack=0.002, release=0.2)
add(4.6, 0.12, noise(0.7), 0.6, release=0.1)
add(4.8, 0.9, lambda t, scrape=noise(0.8): scrape(t) * (0.5 + 0.5 * abs(math.sin(t * 11))), 0.30, attack=0.1, release=0.25)
# black: breathing over you, then the lift arrives somewhere
for at in (5.45, 5.95):
    add(at, 0.4, noise(0.9), 0.14, attack=0.18, release=0.18)
add(6.05, 0.55, tone(880), 0.16, attack=0.004, release=0.5)
add(6.05, 0.55, tone(1318), 0.09, attack=0.004, release=0.5)

# Soft-clip so the scream is harsh without crackling.
with wave.open(sys.argv[1], 'wb') as out:
    out.setnchannels(1)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes(b''.join(struct.pack('<h', int(math.tanh(v * 1.25) * 30500)) for v in mix))
