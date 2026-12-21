"""build_audio.py — Synthesizes the Bahasa Indonesia narrator voiceover (edge-tts),
extracts exact word timings to starter/assets/words.json, and builds the tense cinematic
director's mix (NOTES.md #6):
  - 0.0-1.0s: Tense/epic pirate drone BGM fading in + liquid rum glug/gulp SFX
  - 1.0-2.2s: Sharp katana slash whoosh + piercing metallic shing! + BGM MUTE (audio drop)
  - 2.2-3.5s: Heavy close-mic gulp! + sub-bass hit + rising cinematic tension riser
  - 3.5-4.0s: Blade glint metallic shimmer + riser peaks then SUDDEN STINGER CUT to silence
"""
import asyncio
import json
import os
import subprocess
import tempfile
import wave
import edge_tts
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, "..", "assets"))
FPS = 30
DURATION_FRAMES = 120
DURATION_SEC = DURATION_FRAMES / FPS
SR = 44100

SCRIPT_TEXT = "Kapten nekat menelan rum saat pedang krunya menempel tepat di bawah dagu"
VOICE = "id-ID-ArdiNeural"
RATE = "+2%"  # <= 3% speed adjustment rule


async def synth_voice(mp3_path: str):
    comm = edge_tts.Communicate(SCRIPT_TEXT, VOICE, rate=RATE, boundary="WordBoundary")
    words = []
    audio = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            t0 = chunk["offset"] / 10_000_000
            dur = chunk["duration"] / 10_000_000
            words.append({
                "word": chunk["text"],
                "start": round(t0, 3),
                "end": round(t0 + dur, 3),
                "f0": int(round(t0 * FPS)),
                "f1": int(round((t0 + dur) * FPS)),
            })
    with open(mp3_path, "wb") as f:
        f.write(audio)
    return words


def add_at(buf: np.ndarray, frame: float, sig: np.ndarray, gain: float = 1.0):
    i0 = int(round((frame / FPS) * SR))
    if i0 >= len(buf) or i0 < 0:
        return
    n = min(len(sig), len(buf) - i0)
    buf[i0:i0 + n] += sig[:n].astype(np.float32) * gain


def make_sfx(words):
    rng = np.random.default_rng(42)
    n_tot = int(DURATION_SEC * SR)
    sfx_buf = np.zeros(n_tot, dtype=np.float32)

    by_word = {w["word"].lower(): w for w in words}
    f_menelan = by_word["menelan"]["f0"]
    f_rum = by_word["rum"]["f0"]
    f_saat = by_word["saat"]["f0"]
    f_pedang = by_word["pedang"]["f0"]
    f_menempel = by_word["menempel"]["f0"]
    f_tepat = by_word["tepat"]["f0"]
    f_dagu = by_word["dagu"]["f0"]

    impact_f = f_pedang - 1  # f42: 1 frame before "pedang"
    stinger_cut_f = 117      # f117 (3.90s): sudden stinger cut to silence before Scene 2

    events = []

    def pin(frame: int, label: str, sig: np.ndarray, gain: float):
        add_at(sfx_buf, frame, sig, gain)
        events.append({"frame": int(frame), "time": round(frame / FPS, 3), "sfx": label})

    # 1. f0: Creaking ship deck wood under tense stance
    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    creak = np.sin(2 * np.pi * (98 + 14 * np.sin(2 * np.pi * 11 * t)) * t) * np.exp(-t * 10)
    pin(0, "wood_deck_creak", creak, 0.22)

    # 2. f8 & f18: Liquid rum pouring/glug as Captain lifts yellow mug to lips (0.0-1.0s)
    t = np.linspace(0, 0.14, int(0.14 * SR), endpoint=False)
    glug_f1 = 210 + 260 * np.sin(np.pi * t / 0.14) ** 1.3
    glug1 = (np.sin(2 * np.pi * np.cumsum(glug_f1) / SR) + 0.15 * np.convolve(rng.normal(0, 1, len(t)), np.ones(18) / 18, mode="same")) * np.sin(np.pi * t / 0.14)
    pin(8, "rum_liquid_glug_1", glug1, 0.34)
    pin(f_menelan - 2, "rum_liquid_glug_2", glug1 * 1.12, 0.36)

    # 3. f_rum (f31): Mug edge / leather grip clench as Swordsman prepares to draw
    t = np.linspace(0, 0.12, int(0.12 * SR), endpoint=False)
    grip = (0.6 * np.sin(2 * np.pi * 145 * t) * np.exp(-t * 28) + 0.35 * np.convolve(rng.normal(0, 1, len(t)), np.ones(14) / 14, mode="same") * np.exp(-t * 24))
    pin(f_rum, "hilt_grip_ready", grip, 0.30)

    # 4. f36 (saat): Steel blade sliding out of scabbard tension scrape
    t = np.linspace(0, 0.16, int(0.16 * SR), endpoint=False)
    draw_f = np.linspace(1950, 3100, len(t))
    draw = (0.45 * np.sin(2 * np.pi * np.cumsum(draw_f) / SR) + 0.30 * rng.normal(0, 1, len(t))) * np.sin(np.pi * t / 0.16) * np.exp(-t * 6)
    pin(f_saat, "katana_draw_scrape", draw, 0.28)

    # 5. impact_f - 3 (f39): Razor-sharp katana slash WHOOSH
    t = np.linspace(0, 0.11, int(0.11 * SR), endpoint=False)
    wh_noise = rng.normal(0, 1, len(t))
    wh_lp = np.convolve(wh_noise, np.ones(8) / 8, mode="same")
    wh_sweep = np.sin(2 * np.pi * np.cumsum(np.linspace(920, 260, len(t))) / SR)
    whoosh = (0.72 * wh_lp + 0.35 * wh_sweep) * (np.sin(np.pi * t / 0.11) ** 1.4)
    pin(impact_f - 3, "katana_slash_whoosh", whoosh, 0.54)

    # 6. impact_f (f42): Piercing metallic SHING! + hard blade stop impact (BGM drops dead right here!)
    t = np.linspace(0, 0.65, int(0.65 * SR), endpoint=False)
    shing = (
        0.55 * np.sin(2 * np.pi * 2480 * t) * np.exp(-t * 5.8)
        + 0.42 * np.sin(2 * np.pi * 3715 * t) * np.exp(-t * 7.2)
        + 0.28 * np.sin(2 * np.pi * 5190 * t) * np.exp(-t * 9.5)
        + 0.22 * np.sin(2 * np.pi * 1640 * t) * np.exp(-t * 8.0)
        + 0.30 * np.convolve(rng.normal(0, 1, len(t)), np.ones(4) / 4, mode="same") * np.exp(-t * 36)
        + 0.52 * np.sin(2 * np.pi * np.cumsum(np.linspace(145, 52, len(t))) / SR) * np.exp(-t * 18)
    )
    pin(impact_f, "katana_halt_shing_impact", shing, 0.62)

    # 7. f_menempel (f58): Subtle steel blade resonance shimmer under chin during dead silence
    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    hum = (0.5 * np.sin(2 * np.pi * 2480 * t) + 0.3 * np.sin(2 * np.pi * 3715 * t)) * np.sin(np.pi * t / 0.24) * np.exp(-t * 4)
    pin(f_menempel, "blade_chin_shimmer", hum, 0.18)

    # 8. f68 (2.27s, right at 00:02.2 "tepat di bawah"): Heavy, unmistakable close-mic GULP!
    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    # Two-phase throat swallow: quick upward suction + deep resonant throat drop
    g_freq = np.where(t < 0.08, np.linspace(170, 390, len(t)), np.linspace(380, 115, len(t)))
    heavy_gulp = (
        0.78 * np.sin(2 * np.pi * np.cumsum(g_freq) / SR)
        + 0.32 * np.sin(2 * np.pi * np.cumsum(g_freq * 1.95) / SR)
        + 0.18 * np.convolve(rng.normal(0, 1, len(t)), np.ones(24) / 24, mode="same")
    ) * (np.sin(np.pi * t / 0.24) ** 0.85)
    pin(f_tepat - 1, "captain_heavy_gulp", heavy_gulp, 0.66)

    # 9. f68: Deep cinematic SUB-BASS HIT right under the heavy gulp
    t = np.linspace(0, 0.55, int(0.55 * SR), endpoint=False)
    sub_f = 68 * np.exp(-t * 3.8) + 34
    sub_hit = (np.sin(2 * np.pi * np.cumsum(sub_f) / SR) + 0.25 * np.sin(2 * np.pi * 2 * np.cumsum(sub_f) / SR)) * np.exp(-t * 4.2)
    pin(f_tepat - 1, "sub_bass_hit", sub_hit, 0.68)

    # 10. f71..f117 (2.37s..3.90s): Climbing cinematic TENSION RISER, abruptly cut at stinger_cut_f!
    riser_dur = (stinger_cut_f - 71) / FPS
    t = np.linspace(0, riser_dur, int(riser_dur * SR), endpoint=False)
    u = t / max(1e-4, riser_dur)
    # Exponentially rising tense string pitch + eerie high dissonant shimmer + fast heartbeat pulse
    f_low = 73.42 * (2 ** (1.45 * (u ** 1.65)))
    f_hi = 440.0 * (2 ** (1.25 * (u ** 1.8)))
    trem = 0.72 + 0.28 * np.sin(2 * np.pi * (4.5 + 11.0 * u) * t)
    noise_rise = np.convolve(rng.normal(0, 1, len(t)), np.ones(10) / 10, mode="same")
    riser = (
        0.52 * np.sin(2 * np.pi * np.cumsum(f_low) / SR)
        + 0.34 * np.sin(2 * np.pi * np.cumsum(f_hi) / SR) * trem
        + 0.22 * np.sin(2 * np.pi * np.cumsum(f_hi * 1.06) / SR)  # dissonant minor-second tension
        + 0.26 * noise_rise * (u ** 1.8)
    ) * (0.12 + 0.88 * (u ** 1.9))
    # Razor-sharp 4ms tail cut at stinger_cut_f (no click, instant stinger cut!)
    fade_cut = min(len(riser), int(0.004 * SR))
    riser[-fade_cut:] *= np.linspace(1.0, 0.0, fade_cut)
    pin(71, "tension_riser_climb", riser, 0.44)

    # 11. f86 (just before "dagu"): Subtle sharp eye-dart / blade tension ping
    t = np.linspace(0, 0.16, int(0.16 * SR), endpoint=False)
    side_eye_tick = (0.55 * np.sin(2 * np.pi * 1320 * t) + 0.35 * np.sin(2 * np.pi * 2640 * t)) * np.exp(-t * 22)
    pin(f_dagu - 3, "side_eye_tension_tick", side_eye_tick, 0.24)

    # 12. f108 (3.60s, during 0.5s climax hold): Bright metallic BLADE GLINT shimmer
    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    glint_f = np.linspace(2900, 4650, len(t))
    glint = (
        0.55 * np.sin(2 * np.pi * np.cumsum(glint_f) / SR)
        + 0.40 * np.sin(2 * np.pi * 3520 * t)
    ) * np.sin(np.pi * t / 0.24) * np.exp(-t * 5.5)
    pin(108, "blade_glint_shimmer", glint, 0.38)

    # Enforce absolute silence after stinger_cut_f (f117..f119 = sharp stinger cut into Scene 2!)
    cut_i = int(round((stinger_cut_f / FPS) * SR))
    fade = int(0.005 * SR)
    if cut_i < n_tot:
        sfx_buf[max(0, cut_i - fade):cut_i] *= np.linspace(1.0, 0.0, min(fade, cut_i))
        sfx_buf[cut_i:] = 0.0
    events.append({"frame": stinger_cut_f, "time": round(stinger_cut_f / FPS, 3), "sfx": "stinger_cut_silence"})

    return sfx_buf, events, impact_f, stinger_cut_f


def make_tense_bgm(impact_f: int, stinger_cut_f: int) -> np.ndarray:
    """Tense/epic low pirate string drone & dark pulse:
      - 0.0-1.35s: fades in gradually under Captain's rum sip
      - 1.38-2.25s (f41..f68): HARD AUDIO DROP (BGM muted cleanly on the katana shing!)
      - 2.25-3.90s (f68..f117): returns dark and pulsing under gulp & riser
      - 3.90-4.00s (f117..f119): STINGER CUT to absolute silence
    """
    n = int(DURATION_SEC * SR)
    t = np.linspace(0, DURATION_SEC, n, endpoint=False)
    rng = np.random.default_rng(13)

    # Dark D-minor Phrygian cello drone (D2=73.42, A2=110.0, Eb3=155.56) + low tense ostinato pulse
    drone = (
        0.55 * np.sin(2 * np.pi * 73.42 * t)
        + 0.30 * np.sin(2 * np.pi * 146.83 * t)
        + 0.22 * np.sin(2 * np.pi * 110.00 * t)
        + 0.14 * np.sin(2 * np.pi * 155.56 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 1.2 * t))
    )
    # Slow dramatic percussion pulse (every 0.5s)
    pulse = np.zeros(n, dtype=np.float32)
    for beat_t in [0.0, 0.5, 1.0, 2.5, 3.0, 3.5]:
        i0 = int(beat_t * SR)
        ln = min(int(0.32 * SR), n - i0)
        if ln <= 0:
            continue
        tt = np.linspace(0, ln / SR, ln, endpoint=False)
        hit = np.sin(2 * np.pi * (82 * np.exp(-tt * 7) + 46) * tt) * np.exp(-tt * 9.5)
        pulse[i0:i0 + ln] += hit.astype(np.float32)

    # Soft dark sea wind wash
    wash = np.convolve(rng.normal(0, 1, n).astype(np.float32), np.ones(90) / 90, mode="same")

    bed = (0.64 * drone + 0.45 * pulse + 0.18 * wash).astype(np.float32)

    # Dynamic BGM envelope: fade in -> HARD AUDIO DROP on impact_f..f68 -> tense climb -> STINGER CUT at f117
    env = np.ones(n, dtype=np.float32)
    # 0.0 -> 0.8s smooth fade in from quiet
    fade_in_n = int(0.85 * SR)
    env[:fade_in_n] = np.linspace(0.28, 1.0, fade_in_n)

    # Audio drop: mute BGM cleanly at impact_f - 0.5f (1.38s) until f68 (2.27s)
    drop_start = int(((impact_f - 0.5) / FPS) * SR)
    drop_end = int((68 / FPS) * SR)
    ramp_dn = int(0.025 * SR)
    ramp_up = int(0.18 * SR)
    env[max(0, drop_start - ramp_dn):drop_start] *= np.linspace(1.0, 0.0, min(ramp_dn, drop_start))
    env[drop_start:drop_end] = 0.0
    env[drop_end:min(n, drop_end + ramp_up)] = np.linspace(0.0, 1.15, min(ramp_up, n - drop_end))
    env[min(n, drop_end + ramp_up):] = 1.15

    # Stinger cut at stinger_cut_f (f117 = 3.90s): instant cut to 0.0
    cut_i = int((stinger_cut_f / FPS) * SR)
    fade_c = int(0.005 * SR)
    env[max(0, cut_i - fade_c):cut_i] *= np.linspace(1.0, 0.0, min(fade_c, cut_i))
    env[cut_i:] = 0.0

    return bed * env


def main():
    os.makedirs(ASSETS, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        mp3_path = os.path.join(td, "vo.mp3")
        wav_vo = os.path.join(td, "vo.wav")
        words = asyncio.run(synth_voice(mp3_path))

        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", mp3_path, "-ac", "1", "-ar", str(SR), wav_vo],
            check=True,
        )
        with wave.open(wav_vo, "rb") as wf:
            raw = wf.readframes(wf.getnframes())
            vo = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0

    total_n = int(DURATION_SEC * SR)
    vo_pad = np.zeros(total_n, dtype=np.float32)
    copy_n = min(len(vo), total_n)
    vo_pad[:copy_n] = vo[:copy_n]

    # Normalize voiceover RMS to ~0.18 (-15 dBFS)
    vo_rms = float(np.sqrt(np.mean(vo_pad[vo_pad != 0] ** 2))) if np.any(vo_pad != 0) else 0.1
    vo_pad = vo_pad * (0.18 / max(1e-4, vo_rms))

    sfx_buf, events, impact_f, stinger_cut_f = make_sfx(words)
    bgm = make_tense_bgm(impact_f, stinger_cut_f)
    bgm_active = bgm[bgm != 0]
    bed_rms = float(np.sqrt(np.mean(bgm_active ** 2))) if len(bgm_active) else 0.1
    # Mix tense BGM ~17 LU under voice so the audio drop & stinger cut read dramatically
    bgm = bgm * ((0.18 * 0.14) / max(1e-4, bed_rms))

    # Also ensure voiceover is clean before stinger cut (voice ends naturally at ~3.45s = f103)
    cut_i = int((stinger_cut_f / FPS) * SR)
    vo_pad[cut_i:] = 0.0

    mix = vo_pad + sfx_buf * 0.62 + bgm
    peak = float(np.max(np.abs(mix)))
    if peak > 0.94:
        mix = mix * (0.94 / peak)

    out_wav = os.path.join(ASSETS, "hook_mix.wav")
    pcm = np.clip(mix * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    meta = {
        "script": SCRIPT_TEXT,
        "language": "id-ID",
        "voice": VOICE,
        "rate": RATE,
        "wpm": round((len(words) / DURATION_SEC) * 60, 1),
        "fps": FPS,
        "durationFrames": DURATION_FRAMES,
        "impactFrame": impact_f,
        "stingerCutFrame": stinger_cut_f,
        "words": words,
    }
    with open(os.path.join(ASSETS, "words.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    with open(os.path.join(ASSETS, "sfx.json"), "w", encoding="utf-8") as f:
        json.dump({"count": len(events), "perSecond": round(len(events) / DURATION_SEC, 2), "events": events}, f, indent=2)

    print(f"Wrote {out_wav}, words.json ({len(words)} words, {meta['wpm']} WPM, impact=f{impact_f}, stingerCut=f{stinger_cut_f}), sfx.json ({len(events)} SFX)")


if __name__ == "__main__":
    main()
