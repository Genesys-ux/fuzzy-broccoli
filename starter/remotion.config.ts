import { Config } from "@remotion/cli/config";
// WebGL in headless Chrome: "angle" works on most Windows/Mac machines; CI Linux uses "swangle" via REMOTION_GL / --gl=swangle.
const gl = (process.env.REMOTION_GL as "angle" | "swangle" | "egl" | "swiftshader" | "vulkan" | undefined) ?? "angle";
Config.setChromiumOpenGlRenderer(gl);
Config.setVideoImageFormat("jpeg");
// assets/ is the public folder: deck.glb, sky_pano.jpg, deck_info.json, hook_mix.wav and cast art
Config.setPublicDir("./assets");
