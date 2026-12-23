#!/usr/bin/env python3
"""Gera os 20 efeitos sonoros natalícios (01.mp3 a 20.mp3) em ./audio/.

100% offline e livre de direitos de autor: todos os sons são sintetizados
localmente com NumPy e convertidos para MP3 através do FFmpeg.

Uso:
    python3 generate_audio.py
    python3 generate_audio.py --output-dir ./audio
"""

from __future__ import annotations

import argparse
import math
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100


# =============================================================================
# Primitivas DSP
# =============================================================================

def time_axis(duration: float) -> np.ndarray:
    return np.arange(int(round(duration * SR)), dtype=np.float64) / SR


def noise(length: int, rng: np.random.Generator) -> np.ndarray:
    return rng.standard_normal(length)


def fft_bandpass(x: np.ndarray, low_hz: float | None, high_hz: float | None) -> np.ndarray:
    """Filtro passa-banda/passa-alto/passa-baixo suave via FFT."""
    n = len(x)
    if n == 0:
        return x
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    mask = np.ones_like(freqs)

    if low_hz is not None and low_hz > 0:
        w = max(25.0, low_hz * 0.25)
        ramp = np.clip((freqs - (low_hz - w)) / (2.0 * w), 0.0, 1.0)
        mask *= 0.5 - 0.5 * np.cos(np.pi * ramp)

    if high_hz is not None and high_hz < SR * 0.5:
        w = max(40.0, high_hz * 0.22)
        ramp = np.clip(((high_hz + w) - freqs) / (2.0 * w), 0.0, 1.0)
        mask *= 0.5 - 0.5 * np.cos(np.pi * ramp)

    return np.fft.irfft(spec * mask, n=n)


def biquad_bandpass_timevar(
    x: np.ndarray,
    center_hz: np.ndarray | float,
    q: float = 6.0,
) -> np.ndarray:
    """Filtro passa-banda de estado variável (Chamberlin SVF) com frequência variável."""
    n = len(x)
    if np.isscalar(center_hz):
        fc_arr = np.full(n, float(center_hz), dtype=np.float64)
    else:
        fc_arr = np.asarray(center_hz, dtype=np.float64)

    fc_arr = np.clip(fc_arr, 30.0, SR * 0.42)
    f_arr = 2.0 * np.sin(np.pi * fc_arr / SR)
    damp = 1.0 / max(q, 0.7)

    out = np.empty(n, dtype=np.float64)
    low = 0.0
    band = 0.0
    # Subamostragem de 2x interna evita instabilidade em frequências altas
    for i in range(n):
        f = f_arr[i]
        xi = x[i]
        low += f * band
        high = xi - low - damp * band
        band += f * high
        if band > 10.0:
            band = 10.0
        elif band < -10.0:
            band = -10.0
        out[i] = band
    return out


def biquad_bandpass_static(x: np.ndarray, center_hz: float, q: float = 6.0) -> np.ndarray:
    """Filtro passa-banda RBJ biquad estático via convolução FFT (rápido)."""
    fc = float(np.clip(center_hz, 25.0, SR * 0.45))
    w0 = 2.0 * math.pi * fc / SR
    alpha = math.sin(w0) / (2.0 * max(q, 0.5))
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha
    b = np.array([b0, b1, b2], dtype=np.float64) / a0
    a = np.array([1.0, a1 / a0, a2 / a0], dtype=np.float64)

    n = len(x)
    nfft = 1 << (n - 1).bit_length()
    freqs = 2.0 * math.pi * np.fft.rfftfreq(nfft, d=1.0)
    z1 = np.exp(-1j * freqs)
    z2 = z1 * z1
    h = (b[0] + b[1] * z1 + b[2] * z2) / (a[0] + a[1] * z1 + a[2] * z2)
    return np.fft.irfft(np.fft.rfft(x, n=nfft) * h, n=nfft)[:n]


def apply_reverb(x: np.ndarray, decay: float = 0.45, mix: float = 0.28) -> np.ndarray:
    """Reverberação multi-tap estéreo-mono natural usando atrasos primos."""
    taps_ms = [23.1, 37.3, 53.7, 79.1, 107.9, 149.3, 197.7, 263.1, 341.9]
    y = np.zeros_like(x)
    for idx, ms in enumerate(taps_ms):
        delay = int(round(ms * 0.001 * SR))
        if delay >= len(x):
            continue
        gain = (decay ** (idx + 1)) * (0.9 if idx % 2 == 0 else -0.85)
        y[delay:] += x[:-delay] * gain
    # Passa-baixo leve na cauda para soar orgânico
    y = fft_bandpass(y, 120.0, 5800.0)
    return (1.0 - mix) * x + mix * y


def add_at(dst: np.ndarray, src: np.ndarray, start_s: float, gain: float = 1.0) -> None:
    i0 = int(round(start_s * SR))
    if i0 >= len(dst) or i0 + len(src) <= 0:
        return
    src_start = max(0, -i0)
    dst_start = max(0, i0)
    count = min(len(dst) - dst_start, len(src) - src_start)
    if count > 0:
        dst[dst_start : dst_start + count] += src[src_start : src_start + count] * gain


def exp_env(length: int, attack_s: float, decay_s: float) -> np.ndarray:
    t = np.arange(length, dtype=np.float64) / SR
    att = np.clip(t / max(attack_s, 1e-4), 0.0, 1.0)
    dec = np.exp(-np.maximum(0.0, t - attack_s) / max(decay_s, 1e-4))
    return att * dec


def finalize_audio(x: np.ndarray, target_dbfs: float = -1.5) -> np.ndarray:
    y = np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0)
    # Remove DC
    y = y - np.mean(y)
    # Soft limit leve antes de normalizar
    peak = float(np.max(np.abs(y)))
    if peak < 1e-6:
        return np.zeros_like(y)
    target = 10.0 ** (target_dbfs / 20.0)
    y = y * (target / peak)
    # Fade-in 30 ms e fade-out 80 ms
    fi = min(len(y), int(0.03 * SR))
    fo = min(len(y), int(0.08 * SR))
    if fi > 0:
        y[:fi] *= 0.5 - 0.5 * np.cos(np.linspace(0.0, np.pi, fi))
    if fo > 0:
        y[-fo:] *= 0.5 + 0.5 * np.cos(np.linspace(0.0, np.pi, fo))
    return np.clip(y, -0.99, 0.99)


def write_wav_and_mp3(samples: np.ndarray, mp3_path: Path) -> None:
    pcm = np.int16(np.round(samples * 32767.0))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        with wave.open(tmp.name, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())
        cmd = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            tmp.name,
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "96k",
            "-ac",
            "1",
            "-ar",
            str(SR),
            str(mp3_path),
        ]
        subprocess.run(cmd, check=True)


# =============================================================================
# 20 Efeitos Sonoros Natalícios
# =============================================================================

def sfx_01_sleigh_bells(rng: np.random.Generator) -> np.ndarray:
    """Guizos de trenó — pulso rítmico metálico alegre."""
    dur = 6.0
    out = np.zeros(int(dur * SR), dtype=np.float64)
    beat = 60.0 / 128.0  # ~0.468s
    # Padrão animado de trenó: forte-fraco-forte-fraco com mini-agito
    hits = []
    t_cur = 0.15
    while t_cur < dur - 0.55:
        hits.append((t_cur, 1.0))
        hits.append((t_cur + beat * 0.5, 0.58))
        hits.append((t_cur + beat * 0.75, 0.36))
        t_cur += beat

    bell_freqs = [2820, 3410, 4190, 4870, 5630, 6420, 7380, 8640, 9910, 11250]
    for ts, vel in hits:
        grain_dur = 0.36
        t = time_axis(grain_dur)
        shake = np.zeros_like(t)
        # Vários pequenos guizos numa correia batem ligeiramente desfasados
        for _ in range(9):
            delay = rng.uniform(0.0, 0.045)
            f = float(rng.choice(bell_freqs)) * rng.uniform(0.96, 1.04)
            decay = rng.uniform(0.07, 0.17)
            dt = np.maximum(0.0, t - delay)
            active = (t >= delay).astype(np.float64)
            mod = 1.0 + 0.12 * np.sin(2.0 * np.pi * rng.uniform(22, 48) * dt)
            partial = np.sin(2.0 * np.pi * f * dt + rng.uniform(0, 6.28)) * np.exp(-dt / decay)
            partial += 0.45 * np.sin(2.0 * np.pi * f * 1.41 * dt) * np.exp(-dt / (decay * 0.6))
            shake += active * mod * partial * rng.uniform(0.4, 1.0)
        # Transiente metálico brilhante
        clink = fft_bandpass(noise(len(t), rng), 4200, 12500) * exp_env(len(t), 0.002, 0.032)
        shake = shake / 6.0 + clink * 0.32
        add_at(out, shake, ts, gain=vel)

    return apply_reverb(out, decay=0.42, mix=0.22)


def sfx_02_fireplace(rng: np.random.Generator) -> np.ndarray:
    """Lareira a crepitar — leito quente grave e estalos de lenha."""
    dur = 7.0
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Brasa/chama suave modulada lentamente
    rumble = fft_bandpass(noise(n, rng), 55, 290)
    mod = 0.65 + 0.35 * np.sin(2.0 * np.pi * 0.31 * t) * np.sin(2.0 * np.pi * 0.17 * t + 0.9)
    mid_hiss = fft_bandpass(noise(n, rng), 320, 1200) * (0.4 + 0.6 * rng.uniform(0.5, 1.0)) * 0.16
    out = rumble * mod * 1.15 + mid_hiss

    # Estalos secos e crepitar orgânico
    for _ in range(135):
        pos = rng.uniform(0.05, dur - 0.12)
        kind = rng.random()
        if kind < 0.7:
            # Pequeno estalo seco
            cl = int(rng.uniform(0.006, 0.024) * SR)
            snap = fft_bandpass(noise(cl, rng), rng.uniform(1400, 3200), rng.uniform(4200, 8200))
            snap *= exp_env(cl, 0.0005, rng.uniform(0.002, 0.008))
            add_at(out, snap, pos, gain=rng.uniform(0.25, 0.95))
        else:
            # Estalo forte de madeira a rachar
            cl = int(rng.uniform(0.025, 0.075) * SR)
            crack = fft_bandpass(noise(cl, rng), rng.uniform(700, 1600), rng.uniform(3800, 7500))
            crack *= exp_env(cl, 0.0008, rng.uniform(0.006, 0.02))
            body = np.sin(2.0 * np.pi * rng.uniform(260, 520) * (np.arange(cl) / SR)) * exp_env(cl, 0.0005, 0.011)
            add_at(out, crack * 0.95 + body * 0.45, pos, gain=rng.uniform(0.55, 1.25))

    return apply_reverb(out, decay=0.35, mix=0.18)


def sfx_03_wrapping_paper(rng: np.random.Generator) -> np.ndarray:
    """Papel de embrulho a rasgar — 3 gestos fibrosos e farfalhar."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    rips = [
        (0.25, 0.55, 0.75),  # (início, duração, intensidade)
        (1.45, 0.95, 1.0),
        (3.15, 1.15, 0.92),
    ]
    for start, rdur, amp in rips:
        n = int(rdur * SR)
        t = np.arange(n, dtype=np.float64) / SR
        base = fft_bandpass(noise(n, rng), 1800, 7800)
        # Micro-pulso fibroso irregular de rasgão
        burst_rate = rng.uniform(24.0, 42.0)
        env = 0.28 + 0.72 * np.abs(np.sin(2.0 * np.pi * burst_rate * t + 0.4 * np.sin(13.0 * t))) ** 0.7
        # Variação ao longo do rasgão
        macro = np.sin(np.pi * np.clip(t / rdur, 0.0, 1.0)) ** 0.55
        # Impulsos de fibra a rasgar
        fibers = np.zeros(n, dtype=np.float64)
        for _ in range(int(rdur * 60)):
            idx = int(rng.uniform(0, max(1, n - 400)))
            k = int(rng.uniform(80, 320))
            if idx + k < n:
                fibers[idx : idx + k] += fft_bandpass(noise(k, rng), 2600, 9500) * exp_env(k, 0.0005, 0.003)
        rip = (base * env * 0.8 + fibers * 0.65) * macro
        add_at(out, rip, start, gain=amp)

    # Pequenos amarrotados entre os rasgões
    for pos in [0.95, 2.55, 4.5]:
        cdur = 0.38
        n = int(cdur * SR)
        cr = fft_bandpass(noise(n, rng), 1400, 6200)
        # Envelope em rajadas secas
        mod = np.zeros(n)
        for _ in range(14):
            i0 = int(rng.uniform(0, max(1, n - 1200)))
            k = int(rng.uniform(400, 1200))
            mod[i0 : min(n, i0 + k)] += exp_env(min(k, n - i0), 0.003, 0.015)
        add_at(out, cr * np.clip(mod, 0.0, 1.3), pos, gain=0.45)

    return apply_reverb(out, decay=0.28, mix=0.14)


def sfx_04_champagne_cork(rng: np.random.Generator) -> np.ndarray:
    """Rolha de espumante a saltar — torção, estalo oco e efervescência."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # 1. Breve ranger/torcer da rolha (0.2s - 1.1s)
    for ts in [0.25, 0.62, 0.92]:
        n = int(0.16 * SR)
        t = np.arange(n, dtype=np.float64) / SR
        squeak = biquad_bandpass_timevar(noise(n, rng), 320 + 240 * np.sin(2 * np.pi * 6 * t), q=9.0)
        squeak *= np.sin(np.pi * t / 0.16)
        add_at(out, squeak, ts, gain=0.35)

    # 2. Estalo clássico oco da rolha (1.28s)
    p_len = int(0.42 * SR)
    tp = np.arange(p_len, dtype=np.float64) / SR
    # Queda de frequência da cavidade da garrafa (gargalo -> ar)
    f_pop = 135.0 + 460.0 * np.exp(-tp / 0.018)
    phase = 2.0 * np.pi * np.cumsum(f_pop) / SR
    pop_body = np.sin(phase) * exp_env(p_len, 0.001, 0.048)
    pop_hollow = 0.55 * np.sin(phase * 1.92) * exp_env(p_len, 0.001, 0.022)
    pop_burst = fft_bandpass(noise(p_len, rng), 350, 5200) * exp_env(p_len, 0.001, 0.028)
    pop_echo = np.zeros_like(tp)
    echo_delay = int(0.06 * SR)
    pop_echo[echo_delay:] = pop_body[:-echo_delay] * 0.25
    add_at(out, pop_body * 1.35 + pop_hollow + pop_burst * 0.8 + pop_echo, 1.28, gain=1.2)

    # 3. Sopro de gás e espuma borbulhante (1.30s - 5.1s)
    f_len = int(3.8 * SR)
    tf = np.arange(f_len, dtype=np.float64) / SR
    fizz = fft_bandpass(noise(f_len, rng), 2800, 12000)
    fizz_env = np.clip(tf / 0.04, 0.0, 1.0) * np.exp(-tf / 1.55)
    # Pequenas bolhas cintilantes
    bubbles = np.zeros(f_len, dtype=np.float64)
    for _ in range(280):
        pos = rng.uniform(0.02, 3.65)
        bl = int(rng.uniform(0.008, 0.022) * SR)
        tb = np.arange(bl, dtype=np.float64) / SR
        f0 = rng.uniform(900, 3800)
        bub = np.sin(2.0 * np.pi * (f0 * (1.0 + 1.8 * tb / max(tb[-1], 1e-4))) * tb)
        bub *= exp_env(bl, 0.001, rng.uniform(0.003, 0.008))
        i0 = int(pos * SR)
        end = min(f_len, i0 + bl)
        bubbles[i0:end] += bub[: end - i0] * rng.uniform(0.15, 0.55) * math.exp(-pos / 2.2)

    add_at(out, fizz * fizz_env * 0.55 + bubbles * 0.45, 1.30, gain=0.95)
    return apply_reverb(out, decay=0.4, mix=0.22)


def _bell_strike(base_hz: float, dur: float, rng: np.random.Generator, decay_scale: float = 1.0) -> np.ndarray:
    """Síntese modal realista de sino de bronze."""
    t = time_axis(dur)
    # Modos clássicos de sino europeu (razão, amplitude, decaimento relativo)
    modes = [
        (0.500, 0.85, 1.55),   # hum
        (1.000, 1.00, 1.05),   # prime
        (1.183, 0.68, 0.90),   # terça menor
        (1.506, 0.45, 0.72),   # quinta
        (2.000, 0.78, 0.62),   # nominal
        (2.514, 0.30, 0.44),
        (2.662, 0.25, 0.38),
        (3.011, 0.22, 0.30),
        (4.166, 0.14, 0.20),
    ]
    y = np.zeros_like(t)
    for ratio, amp, rel_dec in modes:
        f = base_hz * ratio * rng.uniform(0.9985, 1.0015)
        dec = 2.6 * decay_scale * rel_dec
        beat = 1.0 + 0.08 * np.sin(2.0 * np.pi * rng.uniform(0.6, 1.8) * t)
        y += amp * beat * np.sin(2.0 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / dec)

    # Impacto metálico do badalo
    clapper = fft_bandpass(noise(len(t), rng), base_hz * 1.4, min(9500, base_hz * 8.0))
    clapper *= exp_env(len(t), 0.002, 0.045)
    return y * 0.48 + clapper * 0.45


def sfx_05_church_bells(rng: np.random.Generator) -> np.ndarray:
    """Sinos de igreja à meia-noite — 3 badaladas solenes com eco."""
    dur = 7.5
    out = np.zeros(int(dur * SR), dtype=np.float64)
    # 3 sinos solenes (Ré, Sol grave, Ré)
    strikes = [(0.2, 293.66, 0.92), (2.25, 220.00, 1.0), (4.25, 293.66, 0.96)]
    for ts, hz, vel in strikes:
        s = _bell_strike(hz, 4.8, rng, decay_scale=1.15)
        add_at(out, s, ts, gain=vel)
    return apply_reverb(out, decay=0.62, mix=0.38)


def sfx_06_snow_footsteps(rng: np.random.Generator) -> np.ndarray:
    """Passos na neve fresca — 7 passadas com ranger crocante granular."""
    dur = 6.5
    out = np.zeros(int(dur * SR), dtype=np.float64)
    ts = 0.35
    for idx in range(7):
        step_dur = rng.uniform(0.32, 0.42)
        n = int(step_dur * SR)
        t = np.arange(n, dtype=np.float64) / SR
        # Impacto abafado na neve
        thud = fft_bandpass(noise(n, rng), 55, 240) * exp_env(n, 0.018, 0.075)
        # Compressão crocante dos cristais de gelo
        crunch_env = np.sin(np.pi * np.clip(t / step_dur, 0.0, 1.0)) ** 0.85
        crunch = fft_bandpass(noise(n, rng), 1300, 5200) * crunch_env
        # Granulação interna (micro-fraturas de gelo)
        grains = np.zeros(n, dtype=np.float64)
        for _ in range(42):
            i0 = int(rng.uniform(0.02 * SR, max(0.03 * SR, n - 500)))
            k = int(rng.uniform(120, 420))
            if i0 + k < n:
                grains[i0 : i0 + k] += fft_bandpass(noise(k, rng), 1800, 6800) * exp_env(k, 0.001, 0.004)
        step = thud * 0.65 + (crunch * 0.7 + grains * 0.55) * 0.95
        add_at(out, step, ts, gain=rng.uniform(0.82, 1.05))
        ts += rng.uniform(0.76, 0.90) + (0.04 if idx % 2 else -0.02)

    return apply_reverb(out, decay=0.25, mix=0.14)


def sfx_07_roasting_chestnuts(rng: np.random.Generator) -> np.ndarray:
    """Castanhas a assar — chiado seco quente e estalos ocos de casca."""
    dur = 6.5
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Brasas secas e calor contínuo
    embers = fft_bandpass(noise(n, rng), 180, 1100) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.45 * t)) * 0.35
    dry_sizzle = fft_bandpass(noise(n, rng), 2600, 8600) * (0.6 + 0.4 * np.sin(2 * np.pi * 1.1 * t + 1.0)) * 0.28
    out = embers + dry_sizzle

    # Estalos ocos característicos da casca da castanha a abrir
    for _ in range(36):
        pos = rng.uniform(0.12, dur - 0.18)
        pl = int(rng.uniform(0.035, 0.11) * SR)
        tp = np.arange(pl, dtype=np.float64) / SR
        f_shell = rng.uniform(750, 1650)
        pop = np.sin(2.0 * np.pi * f_shell * tp) * exp_env(pl, 0.0008, rng.uniform(0.006, 0.014))
        shell_noise = fft_bandpass(noise(pl, rng), 1100, 4800) * exp_env(pl, 0.0008, 0.011)
        if rng.random() < 0.35:
            # Pequeno sopro de vapor a sair pelo corte da castanha
            puff = fft_bandpass(noise(pl, rng), 2200, 7500) * exp_env(pl, 0.006, 0.038) * 0.55
        else:
            puff = 0.0
        add_at(out, pop * 0.75 + shell_noise * 0.8 + puff, pos, gain=rng.uniform(0.4, 1.05))

    return apply_reverb(out, decay=0.26, mix=0.14)


def sfx_08_frying_rabanadas(rng: np.random.Generator) -> np.ndarray:
    """Rabanadas e sonhos a fritar — óleo quente vivo e dois mergulhos."""
    dur = 6.5
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Base de fritura intensa (alta frequência brilhante + borbulhar médio)
    base_hiss = fft_bandpass(noise(n, rng), 2400, 11500)
    mid_boil = fft_bandpass(noise(n, rng), 520, 2200)
    env = np.full(n, 0.45, dtype=np.float64)
    # Dois mergulhos no óleo quente
    for drop_t, amp in [(0.55, 1.15), (3.15, 1.05)]:
        dt = np.maximum(0.0, t - drop_t)
        active = (t >= drop_t).astype(np.float64)
        splash = active * np.clip(dt / 0.04, 0.0, 1.0) * np.exp(-dt / 1.45)
        env += amp * splash

    # Modulação granular rápida de óleo a borbulhar
    bubble_mod = 0.65 + 0.35 * np.sin(2.0 * np.pi * 17.0 * t + 0.7 * np.sin(2.0 * np.pi * 3.1 * t))
    out = base_hiss * env * 0.52 + mid_boil * env * bubble_mod * 0.38

    # Mini-estalos de humidade/óleo
    for _ in range(180):
        pos = rng.uniform(0.05, dur - 0.06)
        k = int(rng.uniform(0.004, 0.014) * SR)
        spk = fft_bandpass(noise(k, rng), 2800, 11800) * exp_env(k, 0.0005, rng.uniform(0.0015, 0.005))
        add_at(out, spk, pos, gain=rng.uniform(0.18, 0.65))

    return apply_reverb(out, decay=0.22, mix=0.12)


def _music_box_note(freq: float, dur: float, rng: np.random.Generator) -> np.ndarray:
    t = time_axis(dur)
    y = np.sin(2.0 * np.pi * freq * t) * np.exp(-t / 1.05)
    y += 0.28 * np.sin(2.0 * np.pi * freq * 2.0 * t + 0.2) * np.exp(-t / 0.55)
    y += 0.16 * np.sin(2.0 * np.pi * freq * 3.98 * t + 0.5) * np.exp(-t / 0.18)
    y += 0.10 * np.sin(2.0 * np.pi * freq * 5.76 * t) * np.exp(-t / 0.08)
    # Clique metálico do pino no dente de aço
    pluck = fft_bandpass(noise(len(t), rng), min(7000, freq * 2.2), 11500) * exp_env(len(t), 0.0005, 0.006)
    return (y * 0.72 + pluck * 0.18) * np.clip(t / 0.002, 0.0, 1.0)


def sfx_09_music_box(rng: np.random.Generator) -> np.ndarray:
    """Caixa de música natalícia — corda + melodia tradicional Jingle Bells."""
    dur = 7.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # Dar corda (3 cliques mecânicos no início)
    for ts in [0.15, 0.36, 0.57]:
        cl = int(0.06 * SR)
        click = fft_bandpass(noise(cl, rng), 1800, 6200) * exp_env(cl, 0.001, 0.012)
        add_at(out, click, ts, gain=0.45)

    # Jingle Bells (domínio público) em Sol maior / oitava aguda
    n2f = {
        "B5": 987.77, "A5": 880.00, "G5": 783.99, "D5": 587.33,
        "C6": 1046.50, "D6": 1174.66, "E6": 1318.51, "Fs5": 739.99,
    }
    melody = [
        ("B5", 0.34), ("B5", 0.34), ("B5", 0.68),
        ("B5", 0.34), ("B5", 0.34), ("B5", 0.68),
        ("B5", 0.34), ("D6", 0.34), ("G5", 0.48), ("A5", 0.20),
        ("B5", 1.15),
    ]
    t_cur = 0.92
    for idx, (note, ndur) in enumerate(melody):
        # Ligeiro abrandar mecânico nas últimas notas
        ritard = 1.0 + (0.04 * max(0, idx - 7))
        add_at(out, _music_box_note(n2f[note], 1.9, rng), t_cur, gain=0.9)
        # Baixo simples delicado de caixa de música
        if idx in (0, 3, 6, 10):
            add_at(out, _music_box_note(n2f["D5"] if idx == 6 else 392.00, 2.2, rng), t_cur, gain=0.35)
        t_cur += ndur * ritard

    return apply_reverb(out, decay=0.48, mix=0.28)


def _synth_ho(duration: float, f0_start: float, f0_end: float, rng: np.random.Generator) -> np.ndarray:
    """Síntese formante vocal para uma sílaba grave e calorosa 'Ho!'."""
    n = int(duration * SR)
    t = np.arange(n, dtype=np.float64) / SR
    # Sopro /h/ inicial
    h_len = min(n, int(0.11 * SR))
    h_breath = np.zeros(n, dtype=np.float64)
    h_breath[:h_len] = fft_bandpass(noise(h_len, rng), 350, 1800) * exp_env(h_len, 0.015, 0.048)

    # Pulso glotal barítono com vibrato suave
    u = t / max(duration, 1e-4)
    f0 = f0_start + (f0_end - f0_start) * (u ** 0.85) + 2.4 * np.sin(2.0 * np.pi * 5.2 * t)
    phase = 2.0 * np.pi * np.cumsum(f0) / SR
    # Onda glotal rica em harmónicos (dente-de-serra suavizado)
    voiced = np.zeros(n, dtype=np.float64)
    for k in range(1, 18):
        voiced += ((-1) ** (k + 1)) * np.sin(k * phase) / (k ** 1.15)
    # Mistura leve de sopro para naturalidade
    voiced += 0.08 * fft_bandpass(noise(n, rng), 250, 1600)

    # Vogal /o/ (português grave): F1~430Hz, F2~820Hz, F3~2350Hz
    f1 = biquad_bandpass_static(voiced, 430.0, q=5.2) * 1.4
    f2 = biquad_bandpass_static(voiced, 820.0, q=6.5) * 0.9
    f3 = biquad_bandpass_static(voiced, 2350.0, q=8.0) * 0.35
    vowel = f1 + f2 + f3

    # Envelope de gargalhada calorosa
    env = np.clip((t - 0.03) / 0.055, 0.0, 1.0) * np.exp(-np.maximum(0.0, t - 0.14) / (duration * 0.42))
    return vowel * env + h_breath * 0.65


def sfx_10_hohoho(rng: np.random.Generator) -> np.ndarray:
    """Gargalhada «Ho, Ho, Ho!» — 3 sílabas barítonas alegres."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)
    # 3 'Ho!' alegres e depois uma pequena risada final suave
    add_at(out, _synth_ho(0.72, 138.0, 108.0, rng), 0.35, gain=0.95)
    add_at(out, _synth_ho(0.74, 132.0, 100.0, rng), 1.42, gain=1.0)
    add_at(out, _synth_ho(0.95, 126.0, 88.0, rng), 2.52, gain=1.05)
    # Eco leve e suspiro bem-disposto
    add_at(out, _synth_ho(0.45, 118.0, 96.0, rng), 3.92, gain=0.35)
    return apply_reverb(out, decay=0.42, mix=0.22)


def sfx_11_winter_wind(rng: np.random.Generator) -> np.ndarray:
    """Vento gelado de inverno — duas rajadas uivantes com assobio."""
    dur = 7.0
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Base de vento amplo e grave
    raw = noise(n, rng)
    low_wind = fft_bandpass(raw, 65, 420)
    gust_env = (
        0.22
        + 0.72 * np.exp(-((t - 2.0) / 1.15) ** 2)
        + 0.85 * np.exp(-((t - 4.75) / 1.35) ** 2)
    )
    # Assobio uivante com filtro passa-banda de alto Q variável
    fc1 = 520.0 + 380.0 * np.exp(-((t - 1.9) / 0.9) ** 2) + 460.0 * np.exp(-((t - 4.6) / 1.1) ** 2)
    fc2 = 820.0 + 290.0 * np.sin(2.0 * np.pi * 0.28 * t + 0.5)
    howl1 = biquad_bandpass_timevar(noise(n, rng), fc1, q=14.0) * gust_env * 2.1
    howl2 = biquad_bandpass_timevar(noise(n, rng), fc2, q=16.0) * (gust_env ** 1.3) * 1.15

    out = low_wind * gust_env * 0.95 + howl1 + howl2
    return apply_reverb(out, decay=0.52, mix=0.28)


def _crack_walnut(rng: np.random.Generator) -> np.ndarray:
    dur = 1.2
    n = int(dur * SR)
    y = np.zeros(n, dtype=np.float64)
    # Rangido curto sob pressão das pegas
    sq_len = int(0.16 * SR)
    t_sq = np.arange(sq_len, dtype=np.float64) / SR
    sq = biquad_bandpass_timevar(noise(sq_len, rng), 800 + 600 * (t_sq / 0.16), q=10.0)
    sq *= np.sin(np.pi * t_sq / 0.16)
    add_at(y, sq, 0.02, gain=0.28)

    # Estalo principal seco da casca dura a partir
    c_len = int(0.22 * SR)
    tc = np.arange(c_len, dtype=np.float64) / SR
    snap_n = fft_bandpass(noise(c_len, rng), 650, 7200) * exp_env(c_len, 0.0005, 0.011)
    wood_mode = (
        np.sin(2.0 * np.pi * 490.0 * tc) * exp_env(c_len, 0.0005, 0.018)
        + 0.7 * np.sin(2.0 * np.pi * 1120.0 * tc) * exp_env(c_len, 0.0005, 0.010)
    )
    add_at(y, snap_n * 1.35 + wood_mode * 0.85, 0.22, gain=1.2)

    # Pequenos fragmentos de casca a cair na mesa de madeira
    for _ in range(7):
        dt = rng.uniform(0.32, 0.88)
        kl = int(0.05 * SR)
        tk = np.arange(kl, dtype=np.float64) / SR
        f = rng.uniform(1200, 2900)
        chip = (np.sin(2.0 * np.pi * f * tk) + 0.5 * fft_bandpass(noise(kl, rng), 1200, 5200))
        chip *= exp_env(kl, 0.0005, rng.uniform(0.004, 0.011))
        add_at(y, chip, dt, gain=rng.uniform(0.18, 0.48))
    return y


def sfx_12_nutcracker(rng: np.random.Generator) -> np.ndarray:
    """Quebra-nozes a partir uma noz — 2 estalos secos de casca dura."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)
    add_at(out, _crack_walnut(rng), 0.75, gain=1.0)
    add_at(out, _crack_walnut(rng), 3.05, gain=0.95)
    return apply_reverb(out, decay=0.28, mix=0.16)


def _choir_voice(freq: float, dur: float, rng: np.random.Generator, formants: tuple[float, float, float]) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    vib_rate = rng.uniform(4.7, 5.7)
    vib = 1.0 + 0.0045 * np.sin(2.0 * np.pi * vib_rate * t + rng.uniform(0, 6.28))
    detune = rng.uniform(0.996, 1.004)
    phase = 2.0 * np.pi * np.cumsum(freq * detune * vib) / SR
    src = np.zeros(n, dtype=np.float64)
    for k in range(1, 14):
        src += ((-1) ** (k + 1)) * np.sin(k * phase) / (k ** 1.1)
    f1, f2, f3 = formants
    y = (
        biquad_bandpass_static(src, f1, q=5.0) * 1.2
        + biquad_bandpass_static(src, f2, q=6.0) * 0.7
        + biquad_bandpass_static(src, f3, q=7.5) * 0.25
    )
    att = np.clip(t / 0.16, 0.0, 1.0)
    rel = np.clip((dur - t) / 0.24, 0.0, 1.0)
    return y * att * rel


def sfx_13_silent_night_choir(rng: np.random.Generator) -> np.ndarray:
    """Coro a cantar 'Noite Feliz' (Stille Nacht, domínio público, 1818)."""
    dur = 8.0
    out = np.zeros(int(dur * SR), dtype=np.float64)
    # Tonalidade de Do maior (compasso 6/8 lento) — frase inicial inconfundível
    # G4 - A4 - G4 - E4 | G4 - A4 - G4 - E4 | D5 - D5 - B4
    notes = [
        # (soprano_hz, alto_hz, tenor_hz, bass_hz, início, duração, formantes)
        (392.00, 329.63, 261.63, 130.81, 0.25, 0.90, (520, 1020, 2500)),  # Noi-
        (440.00, 349.23, 261.63, 130.81, 1.12, 0.36, (440, 1950, 2700)),  # te
        (392.00, 329.63, 261.63, 130.81, 1.46, 0.65, (500, 1100, 2500)),  # fe-
        (329.63, 261.63, 196.00, 130.81, 2.08, 1.35, (340, 2150, 2850)),  # liz

        (392.00, 329.63, 261.63, 130.81, 3.55, 0.90, (520, 1020, 2500)),  # Noi-
        (440.00, 349.23, 261.63, 130.81, 4.42, 0.36, (440, 1950, 2700)),  # te
        (392.00, 329.63, 261.63, 130.81, 4.76, 0.65, (500, 1100, 2500)),  # de
        (329.63, 261.63, 196.00, 130.81, 5.38, 1.45, (720, 1180, 2550)),  # paz
    ]
    for s_hz, a_hz, tn_hz, b_hz, ts, ndur, form in notes:
        chord = np.zeros(int(ndur * SR), dtype=np.float64)
        for vhz, vgain in [(s_hz, 0.95), (s_hz, 0.55), (a_hz, 0.7), (tn_hz, 0.62), (b_hz, 0.72)]:
            chord += _choir_voice(vhz, ndur, rng, form) * vgain
        add_at(out, chord * 0.4, ts, gain=1.0)

    # Eco longo de igreja
    return apply_reverb(out, decay=0.62, mix=0.42)


def sfx_14_scotch_tape(rng: np.random.Generator) -> np.ndarray:
    """Fita-cola a desenrolar e cortar — stick-slip agudo + corte metálico."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    pulls = [(0.35, 1.15, 0.95), (2.35, 1.35, 1.0)]
    for start, pdur, amp in pulls:
        n = int(pdur * SR)
        t = np.arange(n, dtype=np.float64) / SR
        # Stick-slip: banda aguda modulada rapidamente + raspagem característica
        rate = rng.uniform(34.0, 52.0) * (1.0 + 0.35 * (t / pdur))
        mod = 0.25 + 0.75 * (0.5 + 0.5 * np.sin(2.0 * np.pi * np.cumsum(rate) / SR)) ** 1.4
        fc = 2900.0 + 1800.0 * (t / pdur) + 350.0 * np.sin(2.0 * np.pi * 11.0 * t)
        tape = biquad_bandpass_timevar(noise(n, rng), fc, q=3.2) * mod
        hiss = fft_bandpass(noise(n, rng), 3800, 10800) * 0.42
        env = np.clip(t / 0.04, 0.0, 1.0) * np.clip((pdur - t) / 0.03, 0.0, 1.0)
        add_at(out, (tape * 1.4 + hiss) * env, start, gain=amp)

        # Corte seco nos dentes metálicos do suporte
        sn_len = int(0.11 * SR)
        snip = fft_bandpass(noise(sn_len, rng), 2400, 9600) * exp_env(sn_len, 0.0005, 0.016)
        snip += np.sin(2.0 * np.pi * 3850.0 * (np.arange(sn_len) / SR)) * exp_env(sn_len, 0.0005, 0.012) * 0.25
        add_at(out, snip, start + pdur + 0.02, gain=1.05 * amp)

    return apply_reverb(out, decay=0.24, mix=0.14)


def _glass_clink(f1: float, f2: float, dur: float, rng: np.random.Generator) -> np.ndarray:
    t = time_axis(dur)
    y = (
        np.sin(2.0 * np.pi * f1 * t) * np.exp(-t / 1.15)
        + 0.85 * np.sin(2.0 * np.pi * f2 * t) * np.exp(-t / 1.02)
        + 0.35 * np.sin(2.0 * np.pi * (f1 * 2.02) * t) * np.exp(-t / 0.42)
        + 0.28 * np.sin(2.0 * np.pi * (f2 * 2.68) * t) * np.exp(-t / 0.32)
    )
    tap = fft_bandpass(noise(len(t), rng), 3200, 10500) * exp_env(len(t), 0.0004, 0.005)
    return y * 0.52 + tap * 0.42


def sfx_15_crystal_toast(rng: np.random.Generator) -> np.ndarray:
    """Taças de cristal a tilintar (brinde) — 3 toques luminosos."""
    dur = 6.0
    out = np.zeros(int(dur * SR), dtype=np.float64)
    add_at(out, _glass_clink(1182.0, 1344.0, 2.8, rng), 0.45, gain=0.95)
    add_at(out, _glass_clink(1245.0, 1418.0, 2.5, rng), 1.95, gain=0.72)
    add_at(out, _glass_clink(1152.0, 1310.0, 3.2, rng), 3.10, gain=1.0)
    return apply_reverb(out, decay=0.48, mix=0.28)


def sfx_16_midnight_chimes(rng: np.random.Generator) -> np.ndarray:
    """Badaladas da meia-noite — tique-taque de relógio e 4 badaladas."""
    dur = 7.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # Tique-taque de relógio de sala no início
    for idx in range(5):
        f_tick = 1850.0 if idx % 2 == 0 else 1480.0
        cl = int(0.055 * SR)
        tk = np.arange(cl, dtype=np.float64) / SR
        tick = np.sin(2.0 * np.pi * f_tick * tk) * exp_env(cl, 0.0005, 0.007)
        tick += fft_bandpass(noise(cl, rng), 900, 5200) * exp_env(cl, 0.0005, 0.006) * 0.65
        add_at(out, tick, 0.18 + idx * 0.45, gain=0.48)

    # 4 badaladas profundas de relógio antigo
    for idx in range(4):
        s = _bell_strike(246.94, 3.4, rng, decay_scale=0.82)
        add_at(out, s, 2.45 + idx * 1.12, gain=0.95)

    return apply_reverb(out, decay=0.52, mix=0.32)


def sfx_17_kettle_whistle(rng: np.random.Generator) -> np.ndarray:
    """Chaleira a apitar para o chá — fervura crescente e apito de vapor."""
    dur = 6.5
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Água a ferver em crescimento
    boil_env = np.clip(t / 2.2, 0.0, 1.0) * np.clip((5.65 - t) / 0.18, 0.0, 1.0)
    boil = fft_bandpass(noise(n, rng), 180, 1400) * boil_env * 0.42
    # Vapor constante a sair pela tampa
    steam_env = np.clip((t - 1.1) / 1.8, 0.0, 1.0) * np.clip((5.62 - t) / 0.12, 0.0, 1.0)
    steam = fft_bandpass(noise(n, rng), 2600, 10800) * steam_env * 0.48

    # Apito característico a subir em frequência e intensidade
    w_env = (np.clip((t - 1.25) / 2.4, 0.0, 1.0) ** 1.35) * np.clip((5.58 - t) / 0.08, 0.0, 1.0)
    f_whistle = 1980.0 + 440.0 * np.clip((t - 1.25) / 3.2, 0.0, 1.0) + 12.0 * np.sin(2.0 * np.pi * 6.5 * t)
    phase = 2.0 * np.pi * np.cumsum(f_whistle) / SR
    whistle = (np.sin(phase) + 0.16 * np.sin(phase * 2.0) + 0.06 * np.sin(phase * 3.0)) * w_env * 0.68

    out = boil + steam + whistle
    return apply_reverb(out, decay=0.3, mix=0.16)


def sfx_18_reindeer_rooftop(rng: np.random.Generator) -> np.ndarray:
    """Renas a trotar no telhado — cascos em telha oca + arreio subtil."""
    dur = 6.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # Padrão de trote/galope acelerando ligeiramente e depois parando
    stride_t = 0.25
    step_num = 0
    while stride_t < 5.75:
        progress = stride_t / 5.75
        # Intensidade sobe ao aproximar e desce ao parar
        vel = 0.55 + 0.55 * math.sin(math.pi * progress)
        if progress > 0.85:
            vel *= max(0.35, (1.0 - progress) / 0.15)
        for sub_dt, sub_v in [(0.0, 1.0), (0.11, 0.72), (0.21, 0.85)]:
            ts = stride_t + sub_dt + rng.uniform(-0.01, 0.01)
            if ts >= dur - 0.15:
                continue
            hl = int(0.11 * SR)
            th = np.arange(hl, dtype=np.float64) / SR
            # Telha de barro oca ressonante
            f_tile = rng.uniform(320, 620)
            hoof = (
                np.sin(2.0 * np.pi * f_tile * th) * exp_env(hl, 0.001, 0.019)
                + 0.45 * np.sin(2.0 * np.pi * f_tile * 1.95 * th) * exp_env(hl, 0.001, 0.011)
            )
            clack = fft_bandpass(noise(hl, rng), 500, 3200) * exp_env(hl, 0.0008, 0.014)
            add_at(out, hoof * 0.85 + clack * 0.75, ts, gain=vel * sub_v)

        # Leve tinido de arreio a acompanhar o movimento
        if step_num % 2 == 0:
            jl = int(0.14 * SR)
            tj = np.arange(jl, dtype=np.float64) / SR
            jingle = np.sin(2.0 * np.pi * rng.uniform(3800, 6200) * tj) * exp_env(jl, 0.002, 0.04)
            add_at(out, jingle, stride_t + 0.05, gain=0.14 * vel)

        interval = 0.42 if progress < 0.72 else 0.42 + (progress - 0.72) * 0.85
        stride_t += interval
        step_num += 1

    return apply_reverb(out, decay=0.38, mix=0.22)


def sfx_19_match_and_candle(rng: np.random.Generator) -> np.ndarray:
    """Fósforo a riscar e vela a acender — fricção áspera + ignição suave."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # 1. Breve agitar da caixa de fósforos (0.35s - 0.75s)
    for ts in [0.35, 0.52]:
        n = int(0.11 * SR)
        shake = fft_bandpass(noise(n, rng), 900, 4200) * exp_env(n, 0.008, 0.025)
        add_at(out, shake, ts, gain=0.32)

    # 2. Riscar abrasivo do fósforo (1.15s)
    st_len = int(0.24 * SR)
    ts_arr = np.arange(st_len, dtype=np.float64) / SR
    strike = fft_bandpass(noise(st_len, rng), 2100, 8800)
    strike *= np.sin(np.pi * ts_arr / 0.24) ** 0.7
    add_at(out, strike, 1.15, gain=0.88)

    # 3. Ignição rápida ("fwoosh!") + pequeno crepitar do pavio (1.37s)
    ig_len = int(0.55 * SR)
    ti = np.arange(ig_len, dtype=np.float64) / SR
    fwoosh = fft_bandpass(noise(ig_len, rng), 220, 2600) * exp_env(ig_len, 0.012, 0.14)
    crisp = fft_bandpass(noise(ig_len, rng), 2600, 8200) * exp_env(ig_len, 0.004, 0.075)
    add_at(out, fwoosh * 1.15 + crisp * 0.65, 1.37, gain=1.05)

    # 4. Chama silenciosa da vela a queimar (1.8s - 5.1s)
    fl_len = int(3.3 * SR)
    flame = fft_bandpass(noise(fl_len, rng), 110, 850) * exp_env(fl_len, 0.12, 1.9) * 0.22
    add_at(out, flame, 1.8, gain=1.0)
    for _ in range(10):
        pos = rng.uniform(1.6, 4.8)
        k = int(0.016 * SR)
        tk = fft_bandpass(noise(k, rng), 1800, 6200) * exp_env(k, 0.0008, 0.004)
        add_at(out, tk, pos, gain=rng.uniform(0.18, 0.42))

    return apply_reverb(out, decay=0.25, mix=0.14)


def sfx_20_glass_ornament(rng: np.random.Generator) -> np.ndarray:
    """Bola de vidro da árvore a tilintar — vidro oco fino + ramos de pinheiro."""
    dur = 5.5
    out = np.zeros(int(dur * SR), dtype=np.float64)

    # Breve roçar de ramos de pinheiro
    br_len = int(0.65 * SR)
    brush = fft_bandpass(noise(br_len, rng), 1800, 6800) * np.sin(np.pi * np.arange(br_len) / br_len)
    add_at(out, brush, 0.25, gain=0.28)

    # Toques ocos e agudos de bolas de vidro soprado a balançar
    taps = [
        (0.72, 2480.0, 1.0),
        (0.95, 2940.0, 0.65),
        (1.18, 2510.0, 0.35),
        (2.35, 2670.0, 0.92),
        (2.58, 3120.0, 0.62),
        (2.85, 2690.0, 0.34),
        (3.85, 2420.0, 0.85),
        (4.12, 2890.0, 0.45),
    ]
    for ts, f0, vel in taps:
        t = time_axis(1.3)
        y = (
            np.sin(2.0 * np.pi * f0 * t) * np.exp(-t / 0.34)
            + 0.72 * np.sin(2.0 * np.pi * (f0 * 1.44) * t) * np.exp(-t / 0.24)
            + 0.45 * np.sin(2.0 * np.pi * (f0 * 2.13) * t) * np.exp(-t / 0.14)
        )
        ping = fft_bandpass(noise(len(t), rng), 3500, 11800) * exp_env(len(t), 0.0004, 0.004)
        add_at(out, y * 0.58 + ping * 0.42, ts, gain=vel)

    return apply_reverb(out, decay=0.4, mix=0.24)


SOUNDS = [
    ("01.mp3", "Guizos de trenó", sfx_01_sleigh_bells),
    ("02.mp3", "Lareira a crepitar", sfx_02_fireplace),
    ("03.mp3", "Papel de embrulho a rasgar", sfx_03_wrapping_paper),
    ("04.mp3", "Rolha de espumante a saltar", sfx_04_champagne_cork),
    ("05.mp3", "Sinos de igreja à meia-noite", sfx_05_church_bells),
    ("06.mp3", "Passos na neve fresca", sfx_06_snow_footsteps),
    ("07.mp3", "Castanhas a assar", sfx_07_roasting_chestnuts),
    ("08.mp3", "Rabanadas e sonhos a fritar", sfx_08_frying_rabanadas),
    ("09.mp3", "Caixa de música natalícia", sfx_09_music_box),
    ("10.mp3", "Gargalhada «Ho, Ho, Ho!»", sfx_10_hohoho),
    ("11.mp3", "Vento gelado de inverno", sfx_11_winter_wind),
    ("12.mp3", "Quebra-nozes a partir uma noz", sfx_12_nutcracker),
    ("13.mp3", "Coro a cantar «Noite Feliz»", sfx_13_silent_night_choir),
    ("14.mp3", "Fita-cola a desenrolar e cortar", sfx_14_scotch_tape),
    ("15.mp3", "Taças de cristal a tilintar", sfx_15_crystal_toast),
    ("16.mp3", "Badaladas da meia-noite", sfx_16_midnight_chimes),
    ("17.mp3", "Chaleira a apitar para o chá", sfx_17_kettle_whistle),
    ("18.mp3", "Renas a trotar no telhado", sfx_18_reindeer_rooftop),
    ("19.mp3", "Fósforo a riscar e vela a acender", sfx_19_match_and_candle),
    ("20.mp3", "Bola de vidro da árvore a tilintar", sfx_20_glass_ornament),
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Sintetiza os 20 efeitos sonoros natalícios em MP3.")
    parser.add_argument("--output-dir", type=Path, default=Path("audio"), help="Pasta de destino (por omissão: ./audio)")
    parser.add_argument("--seed", type=int, default=20261225, help="Semente aleatória para reprodutibilidade")
    args = parser.parse_args()

    out_dir = args.output_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(args.seed)

    print(f"A gerar {len(SOUNDS)} efeitos sonoros em {out_dir.resolve()} ...")
    for filename, title, fn in SOUNDS:
        raw = fn(rng)
        clean = finalize_audio(raw, target_dbfs=-1.5)
        mp3_path = out_dir / filename
        write_wav_and_mp3(clean, mp3_path)
        size_kb = mp3_path.stat().st_size / 1024.0
        dur_s = len(clean) / SR
        print(f"  ✓ {filename} ({dur_s:.1f}s, {size_kb:.1f} KB) — {title}")

    print("Concluído com sucesso!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
