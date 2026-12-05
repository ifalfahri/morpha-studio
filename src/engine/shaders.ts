export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aUvA;
  attribute vec2 aUvB;
  attribute vec2 aGridUv;
  attribute vec3 aRand;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  uniform float uCameraFov;
  uniform float uGridStep;

  uniform int uRenderMode; // 0 = dots, 1 = ascii
  uniform float uView2D;   // 0 = 3D, 1 = 2D flat

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform sampler2D uDepthTexA;
  uniform sampler2D uDepthTexB;
  uniform float uHasDepthA;
  uniform float uHasDepthB;
  uniform float uAspectA;
  uniform float uAspectB;

  uniform float uWebcamActive;
  uniform sampler2D uWebcamTex;
  uniform float uWebcamAspect;

  uniform float uMorph;
  uniform int uMorphStyle; // 0 = swirl, 1 = scatter, 2 = wave, 3 = direct
  uniform float uMorphTurbulence;

  uniform int uDepthSource; // 0=luma, 1=inverse, 2=saturation, 3=radial, 4=depthMap
  uniform float uDepthStrength;
  uniform float uNoiseAmp;
  uniform float uNoiseSpeed;
  uniform float uNoiseFreq;

  uniform float uParticleSize;
  uniform float uSizeByLuma;
  uniform float uLumaThreshold;
  uniform float uInvertLuma;
  uniform float uAsciiScale;
  uniform float uAsciiContrast;

  uniform float uHoverEnabled;
  uniform int uHoverMode; // 0=repel, 1=attract, 2=vortex, 3=ripple, 4=glow
  uniform vec3 uMouse;
  uniform vec2 uMouseVel;
  uniform float uHoverActive;
  uniform float uHoverRadius;
  uniform float uHoverStrength;
  uniform float uHoverGlowBoost;
  uniform float uAsciiScramble;
  uniform vec4 uShockwaves[4]; // xy = origin, z = age, w = strength

  varying vec4 vColor;
  varying float vLuma;
  varying float vHoverFactor;
  varying float vScramble;
  varying float vVisible;
  varying float vRandSeed;

  // Compact 3D simplex-style trigonometric noise
  vec3 fieldNoise(vec3 p) {
    float nx = sin(p.y * 1.7 + p.z * 1.3) * cos(p.x * 1.1 - p.z * 0.9);
    float ny = cos(p.x * 1.6 - p.z * 1.2) * sin(p.y * 1.2 + p.x * 0.8);
    float nz = sin(p.x * 1.3 + p.y * 1.5) * cos(p.z * 1.4 - p.y * 0.7);
    return vec3(nx, ny, nz);
  }

  float calcLuma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  vec4 decodeSRGB(vec4 srgb) {
    return vec4(pow(max(srgb.rgb, vec3(0.0)), vec3(2.2)), srgb.a);
  }

  float calcSaturation(vec3 c) {
    float maxC = max(c.r, max(c.g, c.b));
    float minC = min(c.r, min(c.g, c.b));
    return maxC > 0.0001 ? (maxC - minC) / maxC : 0.0;
  }

  float computeDepth(vec3 col, vec2 uv, sampler2D dTex, float hasD) {
    float luma = calcLuma(col);
    if (uDepthSource == 0) return (luma - 0.5) * 2.0;
    if (uDepthSource == 1) return (0.5 - luma) * 2.0;
    if (uDepthSource == 2) return (calcSaturation(col) - 0.35) * 2.0;
    if (uDepthSource == 3) {
      float dist = length(uv - 0.5) * 2.0;
      return (1.0 - clamp(dist, 0.0, 1.0)) * 1.6 - 0.4;
    }
    if (uDepthSource == 4 && hasD > 0.5) {
      float d = texture(dTex, uv).r;
      return (d - 0.5) * 2.0;
    }
    return (luma - 0.5) * 2.0;
  }

  vec2 uvToWorldXY(vec2 uv, float aspect) {
    float baseSpan = 3.2;
    float w = aspect >= 1.0 ? baseSpan : baseSpan * aspect;
    float h = aspect >= 1.0 ? baseSpan / aspect : baseSpan;
    return vec2((uv.x - 0.5) * w, (uv.y - 0.5) * h);
  }

  void main() {
    float m = clamp(uMorph, 0.0, 1.0);
    // Smooth cubic ease for wave/morph transitions
    float easeM = m * m * (3.0 - 2.0 * m);

    vec4 colA;
    vec4 colB;
    vec2 xyA;
    vec2 xyB;
    float depthA;
    float depthB;

    if (uWebcamActive > 0.5) {
      // Mirror X for natural webcam preview
      vec2 camUv = vec2(1.0 - aGridUv.x, aGridUv.y);
      vec4 camSample = decodeSRGB(texture(uWebcamTex, camUv));
      colA = camSample;
      colB = camSample;
      xyA = uvToWorldXY(aGridUv, uWebcamAspect);
      xyB = xyA;
      depthA = computeDepth(camSample.rgb, aGridUv, uDepthTexA, 0.0);
      depthB = depthA;
    } else {
      colA = texture(uTexA, aUvA);
      colB = texture(uTexB, aUvB);
      xyA = uvToWorldXY(aUvA, uAspectA);
      xyB = uvToWorldXY(aUvB, uAspectB);
      depthA = computeDepth(colA.rgb, aUvA, uDepthTexA, uHasDepthA);
      depthB = computeDepth(colB.rgb, aUvB, uDepthTexB, uHasDepthB);
    }

    // Per-particle morph progression for Wave Sweep style
    float localM = easeM;
    if (uMorphStyle == 2 && uWebcamActive < 0.5) {
      float diag = (aUvA.x * 0.65 + (1.0 - aUvA.y) * 0.35);
      float stagger = clamp((m * 1.65 - diag * 0.65), 0.0, 1.0);
      localM = stagger * stagger * (3.0 - 2.0 * stagger);
    }

    vec4 blendedColor = mix(colA, colB, localM);
    float rawLuma = calcLuma(blendedColor.rgb);
    float effLuma = uInvertLuma > 0.5 ? (1.0 - rawLuma) : rawLuma;

    float depthScale = uDepthStrength * (1.0 - uView2D);
    vec3 posA = vec3(xyA, depthA * depthScale * 0.65);
    vec3 posB = vec3(xyB, depthB * depthScale * 0.65);

    vec3 pos = mix(posA, posB, localM);

    // Mid-transition 3D choreographed motion
    float arc = sin(localM * 3.14159265);
    if (arc > 0.0005 && uWebcamActive < 0.5) {
      float turb = uMorphTurbulence;
      if (uMorphStyle == 0) {
        // Swirl / Vortex
        float angle = arc * turb * (1.8 + aRand.x * 1.9);
        float c = cos(angle);
        float s = sin(angle);
        vec2 rotXY = vec2(pos.x * c - pos.y * s, pos.x * s + pos.y * c);
        pos.xy = mix(pos.xy, rotXY * (1.0 + arc * 0.25 * turb), arc);
        pos.z += arc * (aRand.z - 0.5) * 1.9 * turb * (1.0 - uView2D * 0.85);
      } else if (uMorphStyle == 1) {
        // Scatter / Explode
        vec3 dir = normalize(vec3(aRand.x - 0.5, aRand.y - 0.5, (aRand.z - 0.5) * (1.0 - uView2D * 0.85)) + 0.001);
        float burst = arc * turb * (0.75 + aRand.y * 1.45);
        pos += dir * burst;
      } else if (uMorphStyle == 2) {
        // Wave Sweep lift
        pos.z += arc * 0.9 * turb * (1.0 - uView2D * 0.8);
        pos.y += arc * sin(aRand.x * 6.2831 + uTime * 3.0) * 0.14 * turb;
      } else {
        // Direct Linear with gentle Z breath
        pos.z += arc * (aRand.z - 0.5) * 0.35 * turb * (1.0 - uView2D);
      }
    }

    // Organic ambient 3D noise / breathing motion
    if (uNoiseAmp > 0.001) {
      vec3 n = fieldNoise(pos * uNoiseFreq + vec3(uTime * uNoiseSpeed, uTime * uNoiseSpeed * 0.7, -uTime * uNoiseSpeed * 0.5));
      pos.xy += n.xy * uNoiseAmp * 0.35;
      pos.z += n.z * uNoiseAmp * (1.0 - uView2D * 0.9);
    }

    // Hover & Mouse Physics
    float hoverFactor = 0.0;
    float scrambleFactor = 0.0;
    if (uHoverEnabled > 0.5 && uHoverActive > 0.001) {
      vec2 toParticle = pos.xy - uMouse.xy;
      float dist = length(toParticle);
      float radius = max(0.05, uHoverRadius);
      if (dist < radius) {
        float normDist = dist / radius;
        float falloff = pow(1.0 - normDist, 2.0) * uHoverActive;
        hoverFactor = falloff;
        vec2 dir2D = dist > 0.0005 ? toParticle / dist : normalize(aRand.xy - 0.5 + 0.001);

        if (uHoverMode == 0) {
          // Repel / Magnetic Push
          pos.xy += dir2D * falloff * uHoverStrength * 0.65;
          pos.z += falloff * uHoverStrength * 0.55 * (1.0 - uView2D * 0.85);
          pos.xy += uMouseVel * falloff * 0.25;
        } else if (uHoverMode == 1) {
          // Attract / Magnetic Pull
          pos.xy -= dir2D * falloff * uHoverStrength * 0.48;
          pos.z += falloff * uHoverStrength * 0.45 * (1.0 - uView2D * 0.85);
        } else if (uHoverMode == 2) {
          // Vortex Swirl
          vec2 tang = vec2(-dir2D.y, dir2D.x);
          pos.xy += (tang * 0.72 - dir2D * 0.22) * falloff * uHoverStrength * 0.65;
          pos.z += sin(normDist * 6.2831 - uTime * 5.0) * falloff * uHoverStrength * 0.45 * (1.0 - uView2D * 0.85);
        } else if (uHoverMode == 3) {
          // 3D Wave Ripple
          float wave = sin(dist * 18.0 - uTime * 9.0) * falloff;
          pos.z += wave * uHoverStrength * 0.65 * (1.0 - uView2D * 0.7);
          pos.xy += dir2D * wave * uHoverStrength * 0.14;
        } else if (uHoverMode == 4) {
          // Glow, Lift & Scramble
          pos.z += falloff * uHoverStrength * 0.32 * (1.0 - uView2D * 0.85);
        }

        scrambleFactor = falloff * uAsciiScramble;
      }
    }

    // Click Shockwaves (up to 4 active rings)
    for (int i = 0; i < 4; i++) {
      vec4 sw = uShockwaves[i];
      if (sw.w > 0.001 && sw.z < 2.2) {
        vec2 dVec = pos.xy - sw.xy;
        float d = length(dVec);
        float waveRadius = sw.z * 2.6;
        float ring = exp(-pow((d - waveRadius) * 4.5, 2.0));
        float decay = max(0.0, 1.0 - sw.z / 2.2) * sw.w;
        float impulse = ring * decay;
        vec2 nDir = d > 0.001 ? dVec / d : vec2(0.0, 1.0);
        pos.xy += nDir * impulse * 0.35;
        pos.z += impulse * 0.75 * (1.0 - uView2D * 0.75);
        hoverFactor = max(hoverFactor, impulse * 0.9);
        scrambleFactor = max(scrambleFactor, impulse * uAsciiScramble);
      }
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Visibility threshold check
    float vis = (blendedColor.a > 0.05 && effLuma >= uLumaThreshold) ? 1.0 : 0.0;
    vVisible = vis;
    vColor = blendedColor;
    vLuma = effLuma;
    vHoverFactor = hoverFactor;
    vScramble = scrambleFactor;
    vRandSeed = aRand.x;

    // Perspective-correct pixel size scaled by grid step
    float fovRad = radians(uCameraFov);
    float cellPx = (uGridStep * uViewportHeight * uPixelRatio) / (2.0 * tan(fovRad * 0.5) * max(0.45, -mvPosition.z));
    float hoverScale = 1.0 + hoverFactor * (0.28 + uHoverGlowBoost * 0.25);

    if (uRenderMode == 1) {
      gl_PointSize = vis > 0.5 ? clamp(cellPx * uAsciiScale * 1.12 * hoverScale, 4.0, 110.0) : 0.0;
    } else {
      float lumaScale = mix(1.0, 0.35 + effLuma * 1.05, uSizeByLuma);
      gl_PointSize = vis > 0.5 ? clamp(cellPx * uParticleSize * 0.65 * lumaScale * hoverScale, 1.5, 96.0) : 0.0;
    }
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uRenderMode; // 0 = dots, 1 = ascii
  uniform int uDotShape;   // 0=circle, 1=soft, 2=square, 3=ring, 4=diamond, 5=plus
  uniform float uOpacity;

  uniform sampler2D uGlyphAtlas;
  uniform float uGlyphCount;
  uniform float uAsciiContrast;

  uniform int uColorMode; // 0=original, 1=mono, 2=duotone, 3=thermal, 4=matrix, 5=tint
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uHueShift;
  uniform float uHoverGlowBoost;

  varying vec4 vColor;
  varying float vLuma;
  varying float vHoverFactor;
  varying float vScramble;
  varying float vVisible;
  varying float vRandSeed;

  vec3 hueRotate(vec3 col, float angleRad) {
    const vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float cosAngle = cos(angleRad);
    return col * cosAngle + cross(k, col) * sin(angleRad) + k * dot(k, col) * (1.0 - cosAngle);
  }

  vec3 thermalPalette(float t) {
    vec3 c0 = vec3(0.05, 0.02, 0.22);
    vec3 c1 = vec3(0.55, 0.05, 0.55);
    vec3 c2 = vec3(0.95, 0.28, 0.12);
    vec3 c3 = vec3(1.00, 0.85, 0.20);
    vec3 c4 = vec3(1.00, 0.99, 0.92);
    if (t < 0.25) return mix(c0, c1, t / 0.25);
    if (t < 0.55) return mix(c1, c2, (t - 0.25) / 0.30);
    if (t < 0.82) return mix(c2, c3, (t - 0.55) / 0.27);
    return mix(c3, c4, (t - 0.82) / 0.18);
  }

  vec3 applyColorGrading(vec3 rgb, float luma) {
    vec3 col = rgb;

    // Color mode remapping
    if (uColorMode == 1) {
      // Monochrome
      col = uPrimaryColor * (0.25 + luma * 1.1);
    } else if (uColorMode == 2) {
      // Duotone
      col = mix(uPrimaryColor, uSecondaryColor, clamp(luma * 1.15, 0.0, 1.0));
    } else if (uColorMode == 3) {
      // Thermal / Infrared
      col = thermalPalette(clamp(luma * 1.05, 0.0, 1.0));
    } else if (uColorMode == 4) {
      // Matrix Phosphor
      vec3 deepG = vec3(0.02, 0.24, 0.08);
      vec3 midG = vec3(0.08, 0.92, 0.35);
      vec3 peakG = vec3(0.75, 1.0, 0.84);
      col = luma < 0.65 ? mix(deepG, midG, luma / 0.65) : mix(midG, peakG, (luma - 0.65) / 0.35);
    } else if (uColorMode == 5) {
      // Tint
      col = mix(rgb, rgb * uPrimaryColor * 1.7, 0.72);
    }

    // Saturation
    float g = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(g), col, uSaturation);

    // Hue shift
    if (abs(uHueShift) > 0.001) {
      col = hueRotate(col, radians(uHueShift));
    }

    // Contrast & Brightness
    col = ((col - 0.5) * uContrast + 0.5) * uBrightness;
    return max(col, vec3(0.0));
  }

  void main() {
    if (vVisible < 0.5) discard;

    vec2 p = gl_PointCoord - 0.5;
    float alpha = 1.0;

    if (uRenderMode == 1) {
      // WebGL ASCII Glyph Atlas sampling
      float mappedLuma = clamp(pow(clamp(vLuma, 0.0, 1.0), 1.0 / max(0.3, uAsciiContrast)), 0.0, 0.999);
      float glyphIdx = floor(mappedLuma * uGlyphCount);

      // Real-time ASCII scramble / decode glitch on hover
      if (vScramble > 0.05) {
        float stepTime = floor(uTime * 18.0);
        float hash = fract(sin(vRandSeed * 91.7 + stepTime * 12.9898) * 43758.5453);
        if (hash < vScramble) {
          glyphIdx = floor(fract(hash * 17.31 + vRandSeed) * max(1.0, uGlyphCount - 1.0)) + 1.0;
          glyphIdx = min(glyphIdx, uGlyphCount - 1.0);
        }
      }

      // Note: gl_PointCoord.y is 0 at top, 1 at bottom; CanvasTexture has flipY=true so top is v=1
      vec2 glyphUv = vec2(
        (glyphIdx + gl_PointCoord.x) / max(1.0, uGlyphCount),
        1.0 - gl_PointCoord.y
      );
      float glyphMask = texture(uGlyphAtlas, glyphUv).a;
      if (glyphMask < 0.08) discard;
      alpha = glyphMask;
    } else {
      // 3D Dot SDF shapes
      float r = length(p);
      if (uDotShape == 0) {
        // Crisp Circle
        if (r > 0.48) discard;
        alpha = smoothstep(0.48, 0.36, r);
      } else if (uDotShape == 1) {
        // Soft Glow Orb
        if (r > 0.5) discard;
        alpha = pow(smoothstep(0.5, 0.04, r), 1.35);
      } else if (uDotShape == 2) {
        // Rounded Square
        vec2 d = abs(p);
        float box = max(d.x, d.y);
        if (box > 0.44) discard;
        alpha = smoothstep(0.44, 0.36, box);
      } else if (uDotShape == 3) {
        // Precision Ring
        if (r > 0.48 || r < 0.22) discard;
        alpha = smoothstep(0.48, 0.40, r) * smoothstep(0.22, 0.29, r);
      } else if (uDotShape == 4) {
        // Diamond
        float dia = abs(p.x) + abs(p.y);
        if (dia > 0.49) discard;
        alpha = smoothstep(0.49, 0.38, dia);
      } else {
        // Technical Plus / Cross
        vec2 d = abs(p);
        float crossDist = min(max(d.x - 0.14, d.y - 0.46), max(d.y - 0.14, d.x - 0.46));
        if (crossDist > 0.02) discard;
        alpha = smoothstep(0.02, -0.04, crossDist);
      }
    }

    vec3 finalColor = applyColorGrading(vColor.rgb, vLuma);

    // Interactive hover luminous highlight
    if (vHoverFactor > 0.005) {
      vec3 highlight = mix(finalColor * 1.45 + vec3(0.08, 0.18, 0.24), vec3(1.0, 0.98, 0.92), 0.25);
      finalColor = mix(finalColor, highlight, clamp(vHoverFactor * uHoverGlowBoost, 0.0, 1.0));
    }

    gl_FragColor = vec4(finalColor, alpha * uOpacity * vColor.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const CRT_VIGNETTE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uScanlines: { value: 0 },
    uVignette: { value: 0.25 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uScanlines;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);

      if (uScanlines > 0.005) {
        float scan = sin(vUv.y * 850.0 + uTime * 2.5) * 0.5 + 0.5;
        float lineMask = mix(1.0, 0.72 + 0.28 * scan, uScanlines);
        // Slight RGB phosphor fringe on CRT mode
        float shift = uScanlines * 0.0012;
        float r = texture2D(tDiffuse, vUv + vec2(shift, 0.0)).r;
        float b = texture2D(tDiffuse, vUv - vec2(shift, 0.0)).b;
        col.rgb = mix(col.rgb, vec3(r, col.g, b), uScanlines * 0.55);
        col.rgb *= lineMask;
      }

      if (uVignette > 0.005) {
        vec2 centered = vUv - 0.5;
        float dist = dot(centered, centered);
        float vig = smoothstep(0.68, 0.12, dist);
        col.rgb *= mix(1.0, vig, uVignette * 0.75);
      }

      gl_FragColor = col;
    }
  `,
};
