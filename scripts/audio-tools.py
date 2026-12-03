#!/usr/bin/env python3
"""Audio QA for Dernier Rempart (D5).

No ffmpeg in the sandbox, so decoding uses miniaudio (MP3/OGG/WAV) and MP3
encoding uses lameenc. Produces, per track: duration, sample rate, integrated
RMS loudness, peak, silence ratio, estimated BPM and loop-seam continuity.

Usage:
  python3 scripts/audio-tools.py analyze public/audio/music/*.mp3
  python3 scripts/audio-tools.py convert in.ogg out.mp3 [maxSeconds]
"""
import json
import math
import sys
import wave

import miniaudio
import numpy as np

TARGET_RATE = 44100


def decode(path: str) -> np.ndarray:
    if path.endswith(".wav"):
        with wave.open(path, "rb") as w:
            frames = w.readframes(w.getnframes())
            data = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            if w.getnchannels() > 1:
                data = data.reshape(-1, w.getnchannels())
            return np.asarray(data, dtype=np.float32)
    decoded = miniaudio.decode_file(path, output_format=miniaudio.SampleFormat.FLOAT32, nchannels=2, sample_rate=TARGET_RATE)
    return np.asarray(decoded.samples, dtype=np.float32).reshape(-1, 2)


def mono(samples: np.ndarray) -> np.ndarray:
    return samples.mean(axis=1) if samples.ndim > 1 else samples


def estimate_bpm(signal: np.ndarray, rate: int = TARGET_RATE) -> float:
    hop = 512
    win = 1024
    if len(signal) < rate * 5:
        return 0.0
    frames = 1 + (len(signal) - win) // hop
    if frames < 8:
        return 0.0
    window = np.hanning(win)
    mags = np.empty((frames, win // 2 + 1), dtype=np.float32)
    for i in range(frames):
        chunk = signal[i * hop : i * hop + win] * window
        mags[i] = np.abs(np.fft.rfft(chunk))
    flux = np.maximum(0.0, np.diff(mags, axis=0)).sum(axis=1)
    flux = flux - flux.mean()
    if not np.any(flux):
        return 0.0
    freqs = np.fft.rfft(flux, n=len(flux) * 2)
    ac = np.fft.irfft(freqs * np.conj(freqs))[: len(flux)]
    ac = ac / (ac[0] + 1e-9)
    min_lag = int(60 / 180 * rate / hop)
    max_lag = int(60 / 55 * rate / hop)
    if max_lag >= len(ac):
        return 0.0
    lag = int(np.argmax(ac[min_lag:max_lag])) + min_lag
    return round(60.0 * rate / hop / lag, 1) if lag else 0.0


def analyze(path: str) -> dict:
    samples = decode(path)
    signal = mono(samples)
    rate = TARGET_RATE
    duration = len(signal) / rate
    rms = float(np.sqrt(np.mean(signal**2) + 1e-12))
    peak = float(np.max(np.abs(signal)))
    frame = int(rate * 0.1)
    frames = [signal[i : i + frame] for i in range(0, len(signal) - frame, frame)]
    silent = sum(1 for f in frames if np.sqrt(np.mean(f**2) + 1e-12) < 10 ** (-50 / 20))
    seam = abs(float(signal[0]) - float(signal[-1]))
    tail = float(np.sqrt(np.mean(signal[-frame:] ** 2) + 1e-12))
    head = float(np.sqrt(np.mean(signal[:frame] ** 2) + 1e-12))
    return {
        "file": path,
        "duration": round(duration, 1),
        "rate": rate,
        "loudness": round(20 * math.log10(rms + 1e-9), 1),
        "peak": round(20 * math.log10(peak + 1e-9), 1),
        "silence": round(silent / max(1, len(frames)), 3),
        "bpm": estimate_bpm(signal, rate),
        "seamDb": round(20 * math.log10((abs(head - tail) + 1e-9) / (tail + 1e-9)), 1),
        "seamSample": round(seam, 4),
    }


def convert(src: str, dst: str, max_seconds: float = 0.0) -> None:
    import lameenc

    samples = decode(src)
    if max_seconds > 0:
        samples = samples[: int(max_seconds * TARGET_RATE)]
    pcm = np.clip(samples, -1, 1)
    pcm16 = (pcm * 32767).astype("<i2")
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(160)
    encoder.set_in_sample_rate(TARGET_RATE)
    encoder.set_channels(2)
    encoder.set_quality(2)
    data = encoder.encode(pcm16.tobytes()) + encoder.flush()
    with open(dst, "wb") as fh:
        fh.write(data)
    print(f"{dst}: {len(data)} bytes, {len(samples) / TARGET_RATE:.1f}s")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    if sys.argv[1] == "convert":
        convert(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 0)
    else:
        rows = [analyze(p) for p in sys.argv[2:]]
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        print("\n| piste | durée | RMS | crête | silence | BPM | couture |")
        print("|---|---|---|---|---|---|---|")
        for r in rows:
            print(f"| {r['file']} | {r['duration']} s | {r['loudness']} dB | {r['peak']} dB | {r['silence']*100:.0f}% | {r['bpm']} | {r['seamSample']} |")
