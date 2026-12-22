// Full 60-second (1800 frames @ 30 fps, 1080x1920) Bahasa Indonesia 3D IK Pirate Short:
// - Locked BEFORE 3D ship deck look (ACESFilmicToneMapping 1.0, matte PBR wood, pale afternoon warship sky, shallow DoF)
// - 4 rigged 15-joint 3D IK pirates (Captain, Swordsman, Quartermaster, Cook)
// - Word-by-word Bahasa Indonesia captions + crisp minimalist science badges during Step 7 (72 JAM / 40%+ ALKOHOL)
// - Exact approved Scene 1 tense hook at f0-f119 + full 8-step story + seamless loop back to f0!
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { cameraAt60, direct60, makeWorld60, S7, S8, type ShotProps } from "./direction_60s";
import { assetsReady, clamp } from "./anim";
import meta60 from "../assets/words_60s.json";

const Scene60: React.FC<{ p: ShotProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const { scene, camera, gl, advance, invalidate } = useThree();
  const W = useMemo(makeWorld60, []);
  const [h] = useState(() => delayRender("deck, sky and 4-pirate 3D IK cast"));

  useEffect(() => {
    assetsReady().then(() => {
      advance(performance.now());
      requestAnimationFrame(() => {
        advance(performance.now());
        continueRender(h);
      });
    });
  }, [h, advance]);

  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.0;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.background = W.set.scene.background;
  scene.fog = W.set.scene.fog ?? null;
  if (!scene.children.includes(W.set.scene)) scene.add(W.set.scene);

  const cam = camera as THREE.PerspectiveCamera;
  cameraAt60(f, cam, p);
  direct60(f, W, cam, p);
  invalidate();
  return null;
};

const IMPACT_WORDS = new Set([
  "pedang",
  "dagu",
  "gila",
  "pingsan",
  "terbakar",
  "bencana",
  "meledak",
  "ambruk",
  "bakteri",
  "mematikan",
  "empat",
  "puluh",
  "persen",
  "steril",
  "selamat",
]);

const Captions60: React.FC<{ frame: number }> = ({ frame }) => {
  const words = meta60.words;
  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    const nextStart = i + 1 < words.length ? words[i + 1].f0 : words[i].f1 + 4;
    const capEnd = Math.min(nextStart, words[i].f1 + 8);
    if (frame >= words[i].f0 && frame < capEnd) {
      activeIdx = i;
      break;
    }
  }
  if (activeIdx < 0) return null;

  const w = words[activeIdx];
  const clean = w.word.toLowerCase().replace(/[^a-z0-9]/g, "");
  let label = w.word;
  if (clean === "di" && words[activeIdx + 1]) label = `di ${words[activeIdx + 1].word}`;
  else if (activeIdx > 0 && words[activeIdx - 1].word.toLowerCase() === "di") label = `di ${w.word}`;

  const isImpact = IMPACT_WORDS.has(clean);
  const fill = isImpact ? "#ff7a5c" : "#ffe46b";

  return (
    <div
      style={{
        position: "absolute",
        left: 80,
        right: 80,
        bottom: 144,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          display: "inline-block",
          padding: "8px 22px",
          borderRadius: 20,
          backgroundColor: "rgba(28, 24, 30, 0.44)",
          fontFamily: "'Segoe UI', Arial, sans-serif",
          fontWeight: 800,
          fontSize: 56,
          lineHeight: 1.08,
          letterSpacing: "0.02em",
          textTransform: "uppercase",
          color: fill,
          textShadow: "0 3px 10px rgba(0, 0, 0, 0.55)",
        }}
      >
        {label}
      </span>
    </div>
  );
};

// Clean upper-safe-zone historical fact callout badge during Step 7 (Science + Analogy)
const ScienceBadge: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < S7 || frame >= S8) return null;
  let title = "";
  let sub = "";
  let accent = "#ff7a5c";
  let localT = 0;

  if (frame < 1460) {
    title = "AIR TONG KAYU: 72 JAM";
    sub = "Bakteri & Alga Berkembang Cepat";
    accent = "#ff7a5c";
    localT = (frame - S7) / (1460 - S7);
  } else if (frame < 1570) {
    title = "RUM > 40% ALKOHOL";
    sub = "Mensterilkan Kuman Berbahaya";
    accent = "#ffe46b";
    localT = (frame - 1460) / (1570 - 1460);
  } else {
    title = "ANALOGI: BOTOL DI BAGASI PANAS";
    sub = "Air Biasa Basi · Alkohol Tetap Steril";
    accent = "#7ce8c8";
    localT = (frame - 1570) / (S8 - 1570);
  }
  const fade = clamp(localT * 8) * clamp((1 - localT) * 8);

  return (
    <div
      style={{
        position: "absolute",
        top: 112,
        left: 72,
        right: 72,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity: fade,
      }}
    >
      <div
        style={{
          padding: "12px 26px",
          borderRadius: 18,
          backgroundColor: "rgba(24, 20, 28, 0.62)",
          border: `2px solid ${accent}`,
          textAlign: "center",
          fontFamily: "'Segoe UI', Arial, sans-serif",
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 900, color: accent, letterSpacing: "0.03em" }}>{title}</div>
        <div style={{ fontSize: 24, fontWeight: 600, color: "#f6f2eb", marginTop: 2 }}>{sub}</div>
      </div>
    </div>
  );
};

export const Short60: React.FC<ShotProps> = (p) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Audio src={staticFile("short_60s_mix.wav")} />
      <AbsoluteFill>
        <ThreeCanvas
          width={1080}
          height={1920}
          shadows
          camera={{ fov: 42, near: 0.05, far: 3000 }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <Scene60 p={p} />
        </ThreeCanvas>
      </AbsoluteFill>
      <ScienceBadge frame={f} />
      <Captions60 frame={f} />
    </AbsoluteFill>
  );
};
