// 4-second Bahasa Indonesia Hook in the exact clean BEFORE visual style (1080x1920, 30 fps):
// - Raw ACESFilmicToneMapping (exposure 1.0), zero CSS tint/vignette, exact BEFORE world.ts & puppet.ts look
// - Indonesian voiceover + frame-pinned SFX mix (hook_mix.wav)
// - Always-on word-by-word Bahasa Indonesia captions in the lower safe band (zero scale-jitter).
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { cameraAt, direct, makeWorld, type ShotProps } from "./direction";
import { assetsReady } from "./anim";
import voiceMeta from "../assets/words.json";

const Scene: React.FC<{ p: ShotProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const { scene, camera, gl, advance, invalidate } = useThree();
  const W = useMemo(makeWorld, []);
  const [h] = useState(() => delayRender("deck, sky and cast art"));
  useEffect(() => {
    assetsReady().then(() => {
      advance(performance.now());
      requestAnimationFrame(() => {
        advance(performance.now());
        continueRender(h);
      });
    });
  }, [h, advance]);

  // Exact BEFORE renderer configuration: ACESFilmicToneMapping at 1.0 exposure + soft shadows
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.0;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.background = W.set.scene.background;
  scene.fog = W.set.scene.fog ?? null;
  if (!scene.children.includes(W.set.scene)) scene.add(W.set.scene);

  const cam = camera as THREE.PerspectiveCamera;
  cameraAt(f, cam, p);
  direct(f, W, cam, p);
  invalidate();
  return null;
};

// Word-by-word Bahasa Indonesia captions (1 active punchy word/unit at a time, lower safe band, zero face overlap)
const Captions: React.FC<{ frame: number }> = ({ frame }) => {
  const words = voiceMeta.words;
  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    const nextStart = i + 1 < words.length ? words[i + 1].f0 : words[i].f1 + 4;
    if (frame >= words[i].f0 && frame < nextStart) {
      activeIdx = i;
      break;
    }
  }
  if (activeIdx < 0) return null;

  const w = words[activeIdx];
  // Pair tiny preposition "di" with "bawah" so it reads naturally at 180 WPM
  let label = w.word;
  if (w.word.toLowerCase() === "di" && words[activeIdx + 1]) label = `di ${words[activeIdx + 1].word}`;
  else if (w.word.toLowerCase() === "bawah" && activeIdx > 0 && words[activeIdx - 1].word.toLowerCase() === "di") label = "di bawah";

  const isImpactWord = w.word.toLowerCase() === "pedang" || w.word.toLowerCase() === "dagu";
  const fill = isImpactWord ? "#ff7a5c" : "#ffe46b";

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
          backgroundColor: "rgba(28, 24, 30, 0.40)",
          fontFamily: "'Segoe UI', Arial, sans-serif",
          fontWeight: 800,
          fontSize: 56,
          lineHeight: 1.08,
          letterSpacing: "0.02em",
          textTransform: "uppercase",
          color: fill,
          textShadow: "0 3px 10px rgba(0, 0, 0, 0.50)",
        }}
      >
        {label}
      </span>
    </div>
  );
};

export const Shot: React.FC<ShotProps> = (p) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Audio src={staticFile("hook_mix.wav")} />
      <AbsoluteFill>
        <ThreeCanvas
          width={1080}
          height={1920}
          shadows
          camera={{ fov: 42, near: 0.05, far: 3000 }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <Scene p={p} />
        </ThreeCanvas>
      </AbsoluteFill>
      <Captions frame={f} />
    </AbsoluteFill>
  );
};
