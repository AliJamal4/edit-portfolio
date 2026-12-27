/* =========================================================
   Hero WebGL background — Three.js fragment shader
   Cinematic light leaks + anamorphic flare + chromatic aberration.
   Reacts to the mouse and pauses when off-screen.
   ========================================================= */
import * as THREE from "three";

const canvas = document.getElementById("hero-gl");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

if (canvas && supportsWebGL()) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  // Soft smoke doesn't need full resolution: half-res is ~4x cheaper and looks the same
  renderer.setPixelRatio(0.5);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec2 uRes;
      uniform vec2 uMouse;

      // Simplex-ish value noise
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
        return v;
      }

      const vec3 red = vec3(1.00, 0.23, 0.18);   // REC red

      // Flowing smoke / light leak (computed once per pixel)
      vec3 smoke(vec2 uv) {
        vec2 p = uv;
        p.x *= uRes.x / uRes.y;
        float t = uTime * 0.06;

        // Flowing smoke / light leak
        vec2 q = vec2(fbm(p * 1.4 + t), fbm(p * 1.4 - t + 3.1));
        float f = fbm(p * 1.8 + q * 2.0 + vec2(t * 2.0, -t));

        vec3 deep  = vec3(0.04, 0.04, 0.05);
        vec3 amber = vec3(1.00, 0.62, 0.10);
        vec3 blue  = vec3(0.16, 0.26, 0.90);

        vec3 col = deep;
        col = mix(col, blue * 0.35, smoothstep(0.35, 0.8, q.y) * 0.8);
        col = mix(col, red * 0.55, smoothstep(0.55, 0.95, f));
        col += amber * pow(smoothstep(0.6, 1.0, f * q.x * 1.6), 3.0) * 0.6;
        return col;
      }

      // Anamorphic flare that follows the mouse (analytic, so cheap to sample 3x)
      vec3 flare(vec2 uv) {
        vec2 m = uMouse;
        float streak = exp(-abs(uv.y - m.y) * 60.0) * exp(-abs(uv.x - m.x) * 1.8);
        float glow = exp(-length((uv - m) * vec2(uRes.x / uRes.y, 1.0)) * 6.0);
        return vec3(0.35, 0.55, 1.0) * streak * 0.55 + red * glow * 0.35;
      }

      void main() {
        vec2 uv = vUv;
        vec3 col = smoke(uv);
        // Chromatic aberration on the flare, growing towards the edges
        vec2 dir = (uv - 0.5) * 0.012;
        col += vec3(flare(uv + dir).r, flare(uv).g, flare(uv - dir).b);

        // Scanlines + vignette
        col *= 0.93 + 0.07 * sin(uv.y * uRes.y * 3.0);
        col *= smoothstep(1.2, 0.35, length(uv - 0.5));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    uniforms.uRes.value.set(w, h);
  };
  resize();
  window.addEventListener("resize", resize);

  const target = new THREE.Vector2(0.5, 0.5);
  window.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    target.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
  }, { passive: true });

  let visible = true;
  new IntersectionObserver(([en]) => (visible = en.isIntersecting)).observe(canvas);

  const clock = new THREE.Clock();
  const render = () => {
    requestAnimationFrame(render);
    if (!visible) return;
    uniforms.uTime.value = reduceMotion ? 10 : clock.getElapsedTime();
    uniforms.uMouse.value.lerp(target, 0.05);
    renderer.render(scene, camera);
  };
  render();
}
