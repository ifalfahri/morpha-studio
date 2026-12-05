<p align="center">
  <img src="./public/logo.svg" alt="MORPHA Studio" width="260" />
</p>

# MORPHA — 3D Dot & ASCII Morph Studio

Interactive WebGL studio for transforming images and live webcam video into **3D particle dot clouds** and **GPU-rendered ASCII art**, with real-time **silhouette morphing**, physics-driven hover interactions, full visual configuration, and a multi-format export suite (including standalone interactive HTML embeds and an AI Agent prompt generator).

Built with **React + TypeScript + Vite + Three.js (Custom GLSL Shaders)** and **Cloudflare Kumo UI**.

---

## Features

- **Unified 60 FPS WebGL Engine (`3D Dots` & `ASCII`)**
  - **3D Dots**: Hybrid 3D depth projection (*Luminance*, *Inverse Luma*, *Saturation*, *Radial Dome*, or custom uploaded *Depth Map*), 3D organic noise/drift, up to `260×260` particles, 6 SDF dot shapes (*Circle*, *Soft Orb*, *Square*, *Ring*, *Diamond*, *Cross+*), brightness-scaled sizing, and threshold masking.
  - **WebGL ASCII**: GPU Glyph Texture Atlas supporting smooth 3D/2D morphing, 6 built-in charsets (*Classic*, *Dense*, *Blocks*, *Binary*, *Matrix Kana*, *Minimal*) + custom ramp input.
- **Multi-Image Sequence Morphing & Live Webcam**
  - 5 built-in high-contrast procedural artworks (*Cyber Bust*, *Saturn Cosmos*, *Origami Fox*, *Sacred Knot*, *Morpho Wing*) plus drag-and-drop image uploads (`PNG`, `JPG`, `WebP`, `SVG`) and per-image custom depth maps.
  - **Silhouette Flow** (particles physically fly from Image A's silhouette into Image B's silhouette) & **Grid Lock** mapping, 4 choreographed transitions (*Swirl Vortex*, *3D Scatter*, *Wave Sweep*, *Direct Blend*), auto-cycle loop, and manual morph scrubber.
  - **Live Webcam** mode with real-time 3D Dot / ASCII rendering and one-click snapshot capture into the morph sequence.
- **Interactive Hover & Mouse Physics**
  - 5 hover modes (*Repel Push*, *Attract Pull*, *Vortex Swirl*, *Wave Ripple*, *Glow & Glitch*) with configurable radius, force, spring return damping, hover glow boost, real-time ASCII glyph scramble, **Click 3D Shockwave**, **Cursor Tilt Parallax**, and free 3D orbit controls.
- **Kumo UI Studio & Presets**
  - Structured dark/light Kumo UI with 6 studio presets (*Neon Hologram*, *Matrix Terminal*, *Obsidian Relief*, *Thermal Pulse*, *3D Block ASCII*, *Minimal Grid*), full color grading, real-time **UnrealBloom**, **CRT Scanlines**, **Vignette**, and transparent canvas support.
- **Export Suite (5 Formats)**
  - **High-Res Image**: `PNG` / Transparent `PNG` / `WebP` at `1×`–`4×` HiDPI.
  - **Interactive Standalone HTML**: Single self-contained `.html` widget with embedded images, shaders, morphing controls, and hover physics.
  - **ASCII & Vector**: Plain `.txt`, colored `.html`, and vector `.svg` (for both Dot and ASCII modes).
  - **3D Point Cloud & Preset**: `.ply` (RGB vertices for Blender/MeshLab), `.obj`, and `.json` preset import/export.
  - **AI Agent Prompt**: Dynamically serialized engineering prompt (`.md` / copyable) with active parameters and optional GLSL shaders for React/Three.js, Next.js/R3F, or Vanilla WebGL.

---

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Toggle Auto-Morph loop |
| `←` / `→` | Morph to previous / next image |
| `M` | Toggle `3D Dots` / `ASCII` mode |
| `R` | Reset 3D camera |
| `I` | Collapse / expand Inspector |
