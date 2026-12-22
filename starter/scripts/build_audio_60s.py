"""build_audio_60s.py — Synthesizes the full 60.0-second (1800 frames @ 30 fps) Bahasa Indonesia
8-step narrative pirate short ("Rahasia Rum & Air Busuk") using edge-tts (id-ID-ArdiNeural, rate=+2%):
  - Segment 0 (0.00-4.00s, f0-f119): EXACT approved Scene 1 tense hook ("Kapten nekat menelan rum...")
    with tense cello drone, liquid glugs, whoosh, piercing shing! + BGM mute drop, f68 heavy gulp + sub-bass,
    tension riser, f108 blade glint, and f117 stinger cut!
  - Segments 1-7 (4.05-60.00s, f121-f1799): Full 8-step story (Context -> Mockery -> Stubborn Reply ->
    Ticking Clock -> Disaster -> Science + Analogy -> Seamless Loop back to Scene 1!).
Writes:
  - starter/assets/short_60s_mix.wav
  - starter/assets/words_60s.json
  - starter/assets/sfx_60s.json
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
DURATION_FRAMES = 1800
DURATION_SEC = DURATION_FRAMES / FPS
SR = 44100

VOICE = "id-ID-ArdiNeural"
RATE = "+3%"  # <= 3% speed rule

# 8-step Bahasa Indonesia narrative script (~163 words -> ~59.0s inside 60.0s, ~166 WPM!)
SEGMENTS = [
    {
        "id": "step1_hook",
        "start_sec": 0.0,
        "text": "Kapten nekat menelan rum saat pedang krunya menempel tepat di bawah dagu.",
    },
    {
        "id": "step2_context",
        "start_sec": 4.05,
        "text": "Abad tujuh belas, stok air kapal menipis. Namun Kapten justru membuang air bersih dan memaksa semua kru menegak rum.",
    },
    {
        "id": "step3_mockery",
        "start_sec": None,
        "gap": 0.14,
        "text": "Juru mudi langsung tertawa mengejek. Kapten gila! Minum alkohol di bawah terik matahari cuma bikin kita pingsan!",
    },
    {
        "id": "step4_reply",
        "start_sec": None,
        "gap": 0.14,
        "text": "Kapten hanya tersenyum dingin. Tertawalah sekarang, asal jangan menangis nanti. Ia lalu menenggak gelas kedua tanpa ragu.",
    },
    {
        "id": "step5_ticking",
        "start_sec": None,
        "gap": 0.16,
        "text": "Tiga hari berlalu, pengejek tampak benar. Kapten sempoyongan di pagar kayu, sementara kru peminum air tawar masih terlihat bugar.",
    },
    {
        "id": "step6_disaster",
        "start_sec": None,
        "gap": 0.18,
        "text": "Namun di hari ketujuh, bencana meledak! Satu per satu peminum air ambruk memegangi perut. Wajah pucat, tubuh lemas, bahkan pendekar tak kuat mengangkat pedangnya!",
    },
    {
        "id": "step7_science",
        "start_sec": None,
        "gap": 0.16,
        "text": "Ternyata air tawar dalam tong kayu jadi sarang bakteri mematikan dalam tujuh puluh dua jam. Kadar alkohol rum empat puluh persen membunuh kuman, persis botol kotor di bagasi mobil panas yang hanya steril oleh alkohol!",
    },
    {
        "id": "step8_loop",
        "start_sec": None,
        "gap": 0.14,
        "text": "Hanya Kapten yang tetap berdiri selamat, itulah sebabnya sore ini,",
    },
]


async def synth_segment(text: str, mp3_path: str):
    comm = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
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
                "rel_start": t0,
                "rel_end": t0 + dur,
            })
    with open(mp3_path, "wb") as f:
        f.write(audio)
    return words


def decode_wav(mp3_path: str, wav_path: str) -> np.ndarray:
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", mp3_path, "-ac", "1", "-ar", str(SR), wav_path],
        check=True,
    )
    with wave.open(wav_path, "rb") as wf:
        raw = wf.readframes(wf.getnframes())
        return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def trim_silence(sig: np.ndarray, thresh: float = 0.008, pad_sec: float = 0.04) -> tuple[np.ndarray, float]:
    idx = np.where(np.abs(sig) > thresh)[0]
    if len(idx) == 0:
        return sig, 0.0
    pad = int(pad_sec * SR)
    i0 = max(0, int(idx[0]) - pad)
    i1 = min(len(sig), int(idx[-1]) + pad)
    return sig[i0:i1], i0 / SR


def add_at(buf: np.ndarray, frame: float, sig: np.ndarray, gain: float = 1.0):
    i0 = int(round((frame / FPS) * SR))
    if i0 >= len(buf) or i0 < 0:
        return
    n = min(len(sig), len(buf) - i0)
    buf[i0:i0 + n] += sig[:n].astype(np.float32) * gain


def build_sfx_and_bgm(words: list[dict], seg_spans: dict[str, dict]):
    rng = np.random.default_rng(42)
    n_tot = int(DURATION_SEC * SR)
    sfx_buf = np.zeros(n_tot, dtype=np.float32)
    events = []

    def pin(frame: int, label: str, sig: np.ndarray, gain: float):
        add_at(sfx_buf, frame, sig, gain)
        events.append({"frame": int(frame), "time": round(frame / FPS, 3), "sfx": label})

    # Reusable sound generators
    def mk_glug():
        t = np.linspace(0, 0.14, int(0.14 * SR), endpoint=False)
        gf = 210 + 260 * np.sin(np.pi * t / 0.14) ** 1.3
        return (np.sin(2 * np.pi * np.cumsum(gf) / SR) + 0.14 * np.convolve(rng.normal(0, 1, len(t)), np.ones(18) / 18, mode="same")) * np.sin(np.pi * t / 0.14)

    def mk_whoosh(dur=0.12, f0=920, f1=240):
        t = np.linspace(0, dur, int(dur * SR), endpoint=False)
        w = np.convolve(rng.normal(0, 1, len(t)), np.ones(8) / 8, mode="same")
        sw = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, len(t))) / SR)
        return (0.70 * w + 0.35 * sw) * (np.sin(np.pi * t / dur) ** 1.3)

    def mk_sub(dur=0.55, f0=72, f1=32):
        t = np.linspace(0, dur, int(dur * SR), endpoint=False)
        sf = (f0 - f1) * np.exp(-t * 4.0) + f1
        return (np.sin(2 * np.pi * np.cumsum(sf) / SR) + 0.25 * np.sin(2 * np.pi * 2 * np.cumsum(sf) / SR)) * np.exp(-t * 4.2)

    def mk_ding(f1=1760, f2=2637, dur=0.25):
        t = np.linspace(0, dur, int(dur * SR), endpoint=False)
        return (0.6 * np.sin(2 * np.pi * f1 * t) + 0.4 * np.sin(2 * np.pi * f2 * t)) * np.exp(-t * 11)

    def mk_thud(f0=135, dur=0.18):
        t = np.linspace(0, dur, int(dur * SR), endpoint=False)
        return np.sin(2 * np.pi * np.cumsum(np.linspace(f0, 42, len(t))) / SR) * np.exp(-t * 16)

    # =========================================================================
    # SCENE 1 (0.0-4.0s, f0-f119): EXACT approved tense hook SFX + stinger cut!
    # =========================================================================
    impact_f = 42
    stinger_cut_f = 117
    glug = mk_glug()

    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    pin(0, "wood_deck_creak", np.sin(2 * np.pi * (98 + 14 * np.sin(2 * np.pi * 11 * t)) * t) * np.exp(-t * 10), 0.22)
    pin(8, "rum_liquid_glug_1", glug, 0.34)
    pin(19, "rum_liquid_glug_2", glug * 1.12, 0.36)
    pin(31, "hilt_grip_ready", mk_thud(155, 0.12), 0.28)
    pin(39, "katana_slash_whoosh", mk_whoosh(0.11), 0.54)

    # f42: Piercing metallic shing!
    t = np.linspace(0, 0.65, int(0.65 * SR), endpoint=False)
    shing = (
        0.55 * np.sin(2 * np.pi * 2480 * t) * np.exp(-t * 5.8)
        + 0.42 * np.sin(2 * np.pi * 3715 * t) * np.exp(-t * 7.2)
        + 0.28 * np.sin(2 * np.pi * 5190 * t) * np.exp(-t * 9.5)
        + 0.30 * np.convolve(rng.normal(0, 1, len(t)), np.ones(4) / 4, mode="same") * np.exp(-t * 36)
        + 0.52 * np.sin(2 * np.pi * np.cumsum(np.linspace(145, 52, len(t))) / SR) * np.exp(-t * 18)
    )
    pin(impact_f, "katana_halt_shing_impact", shing, 0.62)

    # f68: Heavy close-mic GULP! + sub-bass hit
    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    g_freq = np.where(t < 0.08, np.linspace(170, 390, len(t)), np.linspace(380, 115, len(t)))
    heavy_gulp = (
        0.78 * np.sin(2 * np.pi * np.cumsum(g_freq) / SR)
        + 0.32 * np.sin(2 * np.pi * np.cumsum(g_freq * 1.95) / SR)
        + 0.18 * np.convolve(rng.normal(0, 1, len(t)), np.ones(24) / 24, mode="same")
    ) * (np.sin(np.pi * t / 0.24) ** 0.85)
    pin(68, "captain_heavy_gulp", heavy_gulp, 0.66)
    pin(68, "sub_bass_hit_hook", mk_sub(), 0.66)

    # f71..f117: Rising tension riser abruptly stinger-cut at f117
    riser_dur = (stinger_cut_f - 71) / FPS
    t = np.linspace(0, riser_dur, int(riser_dur * SR), endpoint=False)
    u = t / max(1e-4, riser_dur)
    f_low = 73.42 * (2 ** (1.45 * (u ** 1.65)))
    f_hi = 440.0 * (2 ** (1.25 * (u ** 1.8)))
    trem = 0.72 + 0.28 * np.sin(2 * np.pi * (4.5 + 11.0 * u) * t)
    riser = (
        0.52 * np.sin(2 * np.pi * np.cumsum(f_low) / SR)
        + 0.34 * np.sin(2 * np.pi * np.cumsum(f_hi) / SR) * trem
        + 0.22 * np.sin(2 * np.pi * np.cumsum(f_hi * 1.06) / SR)
        + 0.24 * np.convolve(rng.normal(0, 1, len(t)), np.ones(10) / 10, mode="same") * (u ** 1.8)
    ) * (0.12 + 0.88 * (u ** 1.9))
    fade_c = min(len(riser), int(0.004 * SR))
    riser[-fade_c:] *= np.linspace(1.0, 0.0, fade_c)
    pin(71, "hook_tension_riser", riser, 0.44)

    t = np.linspace(0, 0.24, int(0.24 * SR), endpoint=False)
    glint = (0.55 * np.sin(2 * np.pi * np.cumsum(np.linspace(2900, 4650, len(t))) / SR) + 0.4 * np.sin(2 * np.pi * 3520 * t)) * np.sin(np.pi * t / 0.24) * np.exp(-t * 5.5)
    pin(108, "blade_glint_shimmer", glint, 0.38)

    # Hard silence window f117..f119 (3 frames of razor stinger cut!)
    c0, c1 = int((117 / FPS) * SR), int((120 / FPS) * SR)
    sfx_buf[c0:c1] = 0.0
    events.append({"frame": 117, "time": 3.9, "sfx": "stinger_cut_silence"})

    # =========================================================================
    # SCENES 2-8 (f120..f1799): Frame-pinned cinematic foley & accents per beat!
    # =========================================================================
    s2 = seg_spans["step2_context"]["f0"]
    s3 = seg_spans["step3_mockery"]["f0"]
    s4 = seg_spans["step4_reply"]["f0"]
    s5 = seg_spans["step5_ticking"]["f0"]
    s6 = seg_spans["step6_disaster"]["f0"]
    s7 = seg_spans["step7_science"]["f0"]
    s8 = seg_spans["step8_loop"]["f0"]

    # Scene 2 (Context): Transition whoosh + barrel thump + water-spoon push
    pin(s2, "scene2_cut_whoosh", mk_whoosh(0.14, 650, 180), 0.38)
    pin(s2 + 48, "barrel_wood_thump", mk_thud(120, 0.20), 0.35)
    pin(s2 + 95, "mug_clink_context", mk_ding(820, 1340, 0.14), 0.32)

    # Scene 3 (Mockery): Spyglass flick + mocking laugh beats
    pin(s3, "mockery_cut_whoosh", mk_whoosh(0.11, 780, 320), 0.32)
    t = np.linspace(0, 0.22, int(0.22 * SR), endpoint=False)
    laugh_b = np.sin(2 * np.pi * 175 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 15 * t)) * np.exp(-t * 8)
    pin(s3 + 22, "quartermaster_mock_laugh_1", laugh_b, 0.36)
    pin(s3 + 68, "quartermaster_mock_laugh_2", laugh_b * 1.1, 0.36)
    pin(s3 + 115, "spyglass_point_pop", mk_ding(640, 960, 0.12), 0.28)

    # Scene 4 (Stubborn Reply): Calm step + confident second swig!
    pin(s4, "reply_sub_drop", mk_sub(0.35, 64, 38), 0.38)
    pin(s4 + 58, "captain_second_glug_1", glug * 1.15, 0.42)
    pin(s4 + 78, "captain_second_glug_2", glug * 1.2, 0.42)

    # Scene 5 (Ticking Clock): Clock ticks + dizzy wobble boing + smug water gulp
    pin(s5, "time_skip_whoosh", mk_whoosh(0.16, 520, 980), 0.36)
    for k in range(4):
        pin(s5 + 14 + k * 28, f"ticking_clock_{k+1}", mk_ding(1480 if k % 2 == 0 else 1180, 2200, 0.06), 0.24)
    pin(s5 + 65, "captain_dizzy_creak", mk_thud(105, 0.22), 0.30)
    pin(s5 + 135, "quartermaster_water_gulp", glug, 0.36)

    # Scene 6 (Disaster!): HUGE dramatic boom + stomach groans + pan clang + sword droop!
    pin(s6, "disaster_boom_impact", mk_sub(0.70, 90, 28), 0.72)
    pin(s6 + 2, "disaster_crash_whoosh", mk_whoosh(0.18, 1200, 180), 0.48)
    t = np.linspace(0, 0.30, int(0.30 * SR), endpoint=False)
    groan = np.sin(2 * np.pi * np.cumsum(np.linspace(190, 95, len(t))) / SR) * np.sin(np.pi * t / 0.30)
    pin(s6 + 44, "crew_stomach_groan_1", groan, 0.40)
    pin(s6 + 98, "cook_pan_clang", mk_ding(520, 890, 0.28), 0.42)
    pin(s6 + 150, "swordsman_blade_droop", mk_thud(130, 0.24), 0.40)
    pin(s6 + 195, "captain_smug_chime", mk_ding(1568, 2349, 0.24), 0.32)

    # Scene 7 (Science + Analogy): Crisp infographic pings + bacteria bubble + alcohol sparkle!
    pin(s7, "science_reveal_whoosh", mk_whoosh(0.14, 420, 1100), 0.36)
    pin(s7 + 52, "bacteria_bubble_1", glug * 0.9, 0.34)
    pin(s7 + 108, "seventy_two_hours_ping", mk_ding(1318, 1975, 0.22), 0.36)
    pin(s7 + 190, "forty_percent_sparkle", mk_ding(1760, 2637, 0.30), 0.42)
    pin(s7 + 275, "analogy_pop_whoosh", mk_whoosh(0.12, 850, 320), 0.34)
    pin(s7 + 345, "sterilize_clean_ding", mk_ding(2093, 3136, 0.28), 0.38)

    # Scene 8 (Seamless Loop): Heroic swell + subtle bridge into Scene 1!
    pin(s8, "loop_hero_sub", mk_sub(0.50, 74, 36), 0.46)
    pin(s8 + 48, "loop_mug_clink", mk_ding(880, 1320, 0.16), 0.30)
    pin(1788, "loop_bridge_whoosh", mk_whoosh(0.12, 480, 820), 0.28)

    # =========================================================================
    # DYNAMIC CINEMATIC PIRATE BGM ACROSS ALL 60 SECONDS
    # =========================================================================
    t_all = np.linspace(0, DURATION_SEC, n_tot, endpoint=False)
    # Dark D-minor cinematic pirate string/cello bed with evolving 4-bar chord cycle
    # Dm -> Bb -> F -> A7 (8s cycle) + low rhythmic percussion pulse + soft sea wind
    chords = [
        (73.42, 110.00, 146.83, 174.61),  # Dm
        (58.27, 116.54, 146.83, 174.61),  # Bb
        (65.41, 130.81, 164.81, 196.00),  # C/F tension
        (55.00, 110.00, 138.59, 164.81),  # A7
    ]
    bgm = np.zeros(n_tot, dtype=np.float32)
    for sec in range(0, 60, 2):
        i0 = int(sec * SR)
        ln = min(int(2.0 * SR), n_tot - i0)
        tt = np.linspace(0, ln / SR, ln, endpoint=False)
        c = chords[(sec // 2) % len(chords)]
        pad = (
            0.46 * np.sin(2 * np.pi * c[0] * tt)
            + 0.26 * np.sin(2 * np.pi * c[1] * tt)
            + 0.18 * np.sin(2 * np.pi * c[2] * tt)
            + 0.10 * np.sin(2 * np.pi * c[3] * tt)
        )
        # Smooth crossfade at chord edges
        fade = int(0.08 * SR)
        env_c = np.ones(ln, dtype=np.float32)
        env_c[:fade] = np.linspace(0.6, 1.0, fade)
        env_c[-fade:] = np.linspace(1.0, 0.6, fade)
        bgm[i0:i0 + ln] += (pad * env_c).astype(np.float32)

    # Rhythmic low pirate drum pulse (every 0.5s)
    for beat_i in range(120):
        bt = beat_i * 0.5
        i0 = int(bt * SR)
        ln = min(int(0.28 * SR), n_tot - i0)
        if ln <= 0:
            continue
        tt = np.linspace(0, ln / SR, ln, endpoint=False)
        accent = 1.0 if beat_i % 4 == 0 else 0.65
        drum = np.sin(2 * np.pi * (80 * np.exp(-tt * 7.5) + 45) * tt) * np.exp(-tt * 10.5) * accent
        bgm[i0:i0 + ln] += (0.36 * drum).astype(np.float32)

    wash = np.convolve(rng.normal(0, 1, n_tot).astype(np.float32), np.ones(90) / 90, mode="same")
    bgm = 0.84 * bgm + 0.16 * wash

    # Apply Scene 1 exact audio drop (f41.5..f68) & f117..f120 stinger silence, plus subtle disaster swell!
    env = np.ones(n_tot, dtype=np.float32)
    env[:int(0.85 * SR)] = np.linspace(0.30, 1.0, int(0.85 * SR))
    # Audio drop on shing!
    d0, d1 = int((41.5 / FPS) * SR), int((68 / FPS) * SR)
    rmp = int(0.025 * SR)
    env[d0 - rmp:d0] *= np.linspace(1.0, 0.0, rmp)
    env[d0:d1] = 0.0
    env[d1:d1 + int(0.18 * SR)] = np.linspace(0.0, 1.15, int(0.18 * SR))
    # Stinger silence at f117..f120
    sc0, sc1 = int((117 / FPS) * SR), int((120 / FPS) * SR)
    env[sc0 - int(0.005 * SR):sc0] *= np.linspace(1.0, 0.0, int(0.005 * SR))
    env[sc0:sc1] = 0.0
    # Fade back into Scene 2 cleanly
    env[sc1:sc1 + int(0.25 * SR)] = np.linspace(0.25, 0.92, int(0.25 * SR))
    env[sc1 + int(0.25 * SR):] = 0.92
    # Swell during disaster (Step 6)
    dis0, dis1 = int((s6 / FPS) * SR), int((s7 / FPS) * SR)
    env[dis0:dis1] = 1.18
    # Smooth loop bridge back to 0.30 at 60.0s!
    env[-int(0.35 * SR):] = np.linspace(0.95, 0.30, int(0.35 * SR))

    bgm *= env
    return sfx_buf, bgm, events


def main():
    os.makedirs(ASSETS, exist_ok=True)
    total_n = int(DURATION_SEC * SR)
    vo_buf = np.zeros(total_n, dtype=np.float32)
    all_words = []
    seg_spans = {}

    with tempfile.TemporaryDirectory() as td:
        mp3s = [os.path.join(td, f"seg_{i}.mp3") for i in range(len(SEGMENTS))]
        wavs = [os.path.join(td, f"seg_{i}.wav") for i in range(len(SEGMENTS))]

        async def synth_all():
            return await asyncio.gather(*(synth_segment(s["text"], p) for s, p in zip(SEGMENTS, mp3s)))

        all_raw_words = asyncio.run(synth_all())

        cursor = 0.0
        for idx, seg in enumerate(SEGMENTS):
            raw_words = all_raw_words[idx]
            sig = decode_wav(mp3s[idx], wavs[idx])

            if seg["start_sec"] is not None:
                t_start = seg["start_sec"]
                trim_off = 0.0
            else:
                sig, trim_off = trim_silence(sig, thresh=0.008, pad_sec=0.03)
                t_start = cursor + seg.get("gap", 0.16)

            # Normalize each segment cleanly so voice volume is uniform across all 60 seconds
            nz = sig[np.abs(sig) > 0.01]
            rms = float(np.sqrt(np.mean(nz ** 2))) if len(nz) else 0.1
            sig = sig * (0.18 / max(1e-4, rms))

            i0 = int(round(t_start * SR))
            copy_n = min(len(sig), max(0, total_n - i0))
            if copy_n > 0:
                vo_buf[i0:i0 + copy_n] += sig[:copy_n]

            seg_w = []
            for w in raw_words:
                ws = max(t_start, t_start + (w["rel_start"] - trim_off))
                we = max(ws + 0.05, t_start + (w["rel_end"] - trim_off))
                item = {
                    "word": w["word"],
                    "start": round(ws, 3),
                    "end": round(we, 3),
                    "f0": min(DURATION_FRAMES - 1, int(round(ws * FPS))),
                    "f1": min(DURATION_FRAMES, int(round(we * FPS))),
                    "segment": seg["id"],
                }
                all_words.append(item)
                seg_w.append(item)

            seg_end = seg_w[-1]["end"] if seg_w else (t_start + len(sig) / SR)
            seg_spans[seg["id"]] = {
                "start": round(t_start, 3),
                "end": round(seg_end, 3),
                "f0": int(round(t_start * FPS)),
                "f1": min(DURATION_FRAMES, int(round(seg_end * FPS))),
                "words": len(seg_w),
            }
            cursor = seg_end
            print(f"  [{seg['id']:14s}] {t_start:5.2f}s -> {seg_end:5.2f}s (f{seg_spans[seg['id']]['f0']:4d}..f{seg_spans[seg['id']]['f1']:4d}) | {len(seg_w):2d} words")

    # Enforce razor stinger silence at f117..f120 (3.90-4.00s)
    vo_buf[int((117 / FPS) * SR):int((120 / FPS) * SR)] = 0.0

    sfx_buf, bgm, events = build_sfx_and_bgm(all_words, seg_spans)
    bgm_active = bgm[bgm != 0]
    bed_rms = float(np.sqrt(np.mean(bgm_active ** 2))) if len(bgm_active) else 0.1
    bgm = bgm * ((0.18 * 0.13) / max(1e-4, bed_rms))

    mix = vo_buf + sfx_buf * 0.58 + bgm
    peak = float(np.max(np.abs(mix)))
    if peak > 0.94:
        mix = mix * (0.94 / peak)

    out_wav = os.path.join(ASSETS, "short_60s_mix.wav")
    pcm = np.clip(mix * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    last_end = all_words[-1]["end"] if all_words else 0.0
    wpm = round((len(all_words) / max(1.0, last_end)) * 60.0, 1)
    meta = {
        "title": "Rahasia Rum & Air Busuk — 60s Full Pirate Short",
        "language": "id-ID",
        "voice": VOICE,
        "rate": RATE,
        "fps": FPS,
        "durationFrames": DURATION_FRAMES,
        "durationSec": DURATION_SEC,
        "spokenEndSec": round(last_end, 3),
        "wordCount": len(all_words),
        "wpm": wpm,
        "impactFrame": 42,
        "stingerCutFrame": 117,
        "segments": seg_spans,
        "words": all_words,
    }
    with open(os.path.join(ASSETS, "words_60s.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    with open(os.path.join(ASSETS, "sfx_60s.json"), "w", encoding="utf-8") as f:
        json.dump({"count": len(events), "perSecond": round(len(events) / DURATION_SEC, 2), "events": events}, f, indent=2)

    print(f"Wrote {out_wav} ({len(all_words)} words, spokenEnd={last_end:.2f}s / {DURATION_SEC:.1f}s, {wpm} WPM, {len(events)} SFX)")


if __name__ == "__main__":
    main()
