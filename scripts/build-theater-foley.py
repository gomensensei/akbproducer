"""Render the theater props' one-shot foley as mono 24 kHz PCM WAV files."""

import math
import random
import struct
import wave
from pathlib import Path

RATE = 24000
OUT = Path(__file__).resolve().parents[1] / "assets" / "theater-props" / "sfx"
TAU = 2 * math.pi


class Take:
    def __init__(self, seed):
        self.samples = [0.0] * RATE * 2
        self.random = random.Random(seed)

    def brush(self, start, duration, low, high, level, flutter=0):
        """Band-limited friction with independently rippling pressure."""
        slow = fast = 0.0
        low_mix = 1 - math.exp(-TAU * low / RATE)
        high_mix = 1 - math.exp(-TAU * high / RATE)
        offset = round(start * RATE)
        length = round(duration * RATE)
        for i in range(length):
            noise = self.random.uniform(-1, 1)
            fast += high_mix * (noise - fast)
            slow += low_mix * (noise - slow)
            envelope = math.sin(math.pi * i / length) ** 1.35
            pressure = 0.70 + 0.30 * math.sin(TAU * flutter * i / RATE + 1)
            self.samples[offset + i] += (fast - slow) * level * envelope * pressure

    def ring(self, start, decay, frequencies, level):
        offset = round(start * RATE)
        for i in range(round(decay * 6 * RATE)):
            t = i / RATE
            envelope = min(1, t / 0.0018) * math.exp(-t / decay)
            tone = sum(weight * math.sin(TAU * hz * t) for hz, weight in frequencies)
            self.samples[offset + i] += tone * envelope * level

    def rustle(self, start, duration, count, level):
        for _ in range(count):
            at = start + self.random.uniform(0, duration)
            self.brush(at, self.random.uniform(0.005, 0.024), 1250, 7500, level)

    def write(self, name, peak_db):
        last = max(i for i, sample in enumerate(self.samples) if abs(sample) > 0.00004)
        signal = self.samples[:last + round(0.025 * RATE)]
        gain = 10 ** (peak_db / 20) / max(abs(sample) for sample in signal)
        with wave.open(str(OUT / (name + ".wav")), "wb") as output:
            output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            output.writeframes(b"".join(struct.pack("<h", round(x * gain * 32767)) for x in signal))


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, strokes, seed in [
        ("towel-swish", [(0, .41, 1), (.29, .21, .55)], 21),
        ("cotton-fold", [(0, .16, .8), (.13, .19, .75), (.32, .09, .55)], 32),
    ]:
        take = Take(seed)
        for at, duration, level in strokes:
            take.brush(at, duration, 160, 2150, level, 13)
        take.ring(strokes[-1][0] + .07, .033, [(108, 1), (210, .23)], .09)
        take.write(name, -10)

    take = Take(17)
    take.ring(0, .009, [(1060, .7), (2950, .3)], .6)
    take.brush(.001, .014, 1000, 6250, .8)
    take.ring(.041, .016, [(790, .6), (1900, .3)], .3)
    take.write("switch-click", -12)

    take = Take(7)
    for at, level in [(0, .9), (.096, .46)]:
        take.ring(at, .045, [(570, .45), (1505, .34), (3260, .19)], level)
        take.brush(at, .017, 270, 3900, level * .45)
    take.write("acrylic-tap", -11)

    take = Take(51)
    take.brush(0, .15, 580, 4800, .85)
    take.ring(.13, .022, [(315, .75), (690, .25)], .22)
    take.brush(.135, .066, 970, 6350, .55)
    take.write("photo-flick", -11)

    take = Take(63)
    take.brush(0, .36, 790, 5400, 1, 55)
    take.rustle(.02, .31, 35, .75)
    take.ring(.46, .033, [(109, .7), (248, .32)], .52)
    take.brush(.46, .022, 350, 4300, .7)
    take.write("ticket-tear", -9)

    take = Take(84)
    take.brush(0, .39, 410, 3900, .7, 8)
    take.brush(.21, .35, 1000, 6500, .7, 16)
    take.rustle(.04, .43, 23, .6)
    take.brush(.5, .16, 210, 2500, .6)
    take.write("newsprint", -10)

    take = Take(92)
    for at in [0, .18]:
        take.ring(at, .044, [(158, .55), (316, .35), (479, .15)], .7)
        take.brush(at, .09, 220, 1450, .3, 140)
    take.ring(.33, .065, [(830.6, .65), (1661.2, .16)], .28)
    take.write("message-buzz", -11)

    take = Take(93)
    take.ring(0, .045, [(659.3, .8), (1318.6, .17)], .7)
    take.ring(.085, .078, [(988, .8), (1976, .10)], .65)
    take.write("message-sent", -14)

    take = Take(28)
    for at, duration in [(0, .09), (.075, .19)]:
        take.brush(at, duration, 1600, 6600, .8, 68)
    take.ring(.31, .017, [(405, .66), (1250, .27)], .12)
    take.write("pencil-check", -11)

    take = Take(12)
    take.brush(0, .21, 180, 1580, .9)
    take.brush(.13, .17, 390, 3150, .65)
    take.ring(.27, .018, [(285, .7), (645, .16)], .12)
    take.write("fan-swish", -12)

    for name, count, duration in [("foil-open", 46, .35), ("foil-pick", 11, .12)]:
        take = Take(count)
        take.brush(0, duration, 1450, 6700, .65, 39)
        take.rustle(0, duration, count, .95)
        if name == "foil-open":
            take.ring(.39, .055, [(1345, .65), (3080, .22)], .27)
        take.write(name, -11)

    take = Take(45)
    take.brush(0, .21, 1200, 4900, .65, 51)
    take.brush(.18, .17, 290, 2200, .7)
    take.write("paper-seal", -12)

    take = Take(46)
    take.brush(0, .32, 540, 3900, .9)
    take.ring(.36, .048, [(142, .78), (391, .18)], .24)
    take.brush(.36, .06, 350, 2600, .65)
    take.write("letter-drop", -11)

    take = Take(50)
    take.ring(0, .042, [(1230, .8), (2460, .08)], .8)
    take.ring(.09, .055, [(1640, .76), (3280, .07)], .83)
    take.write("pass-beep", -14)


def build_location_sounds():
    take = Take(48)
    for at, pitch in [(0, 1250), (.32, 920)]:
        take.ring(at, .022, [(pitch, .8), (pitch * 2.31, .2)], .7)
    take.write("practice-count", -14)

    take = Take(49)
    take.brush(0, .035, 800, 6200, .8)
    take.ring(.004, .027, [(430, .66), (1440, .27)], .65)
    take.write("studio-slate", -12)

    take = Take(50)
    for at, pitch in [(0, 659), (.16, 523)]:
        take.ring(at, .11, [(pitch, .8), (pitch * 2, .2)], .64)
    take.write("stage-call", -16)


def build_encore():
    """Stereo audience swell, then four answered 'hey' calls with handclaps."""
    rng = random.Random(1648)
    frames = round(3.8 * RATE)
    left, right = [0.] * frames, [0.] * frames

    def voice(at, length, pitch, pan, shout):
        phase = rng.random()
        spread = rng.uniform(.91, 1.09)
        size = round(length * RATE)
        start = round(at * RATE)
        for i in range(size):
            u = i / size
            shape = math.sin(math.pi * u)
            hz = pitch * (1 + shape * (.21 if shout else .43) - .09 * u)
            phase = (phase + hz / RATE) % 1
            # A glottal pulse excites two moving vowel resonances.
            t = phase / hz
            f1 = (640 - 255*u if shout else 420 + 110*shape) * spread
            f2 = (1560 + 500*u if shout else 975 + 210*shape) * spread
            value = (math.sin(TAU*f1*t) * math.exp(-t*330)
                     + .56 * math.sin(TAU*f2*t) * math.exp(-t*490)
                     + .045 * rng.uniform(-1,1)) * shape**.75
            left[start+i] += value * (1-pan)
            right[start+i] += value * pan

    for _ in range(28):
        voice(rng.uniform(0,.33), rng.uniform(.60,1.23), rng.uniform(160,354), rng.uniform(.07,.93), False)
    for beat in [1.45,1.96,2.48,2.99]:
        for _ in range(17):
            voice(beat+rng.uniform(-.047,.054), rng.uniform(.20,.34), rng.uniform(117,258), rng.uniform(.05,.95), True)
        for _ in range(18):
            start = round((beat + rng.uniform(-.08,.13))*RATE)
            pan = rng.random()
            previous = 0
            for i in range(round(.048*RATE)):
                noise = rng.uniform(-1,1)
                clap = (noise-previous)*math.exp(-i/(RATE*.010))*.53
                previous = noise
                left[start+i] += clap*(1-pan)
                right[start+i] += clap*pan
    for channel in [left,right]:
        delay = round(RATE*.083)
        for i in range(delay,frames):
            channel[i] += .23*channel[i-delay]
    gain = 32767 * 10**(-5/20) / max(max(map(abs,left)),max(map(abs,right)))
    with wave.open(str(OUT / "encore-audience.wav"), "wb") as output:
        output.setparams((2,2,RATE,0,"NONE","not compressed"))
        output.writeframes(b"".join(struct.pack("<hh",round(l*gain),round(r*gain)) for l,r in zip(left,right)))


if __name__ == "__main__":
    build()
    build_location_sounds()
    build_encore()
