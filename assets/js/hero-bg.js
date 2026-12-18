// Faint interactive Three.js dot field behind the hero. Loaded as a module; Three.js itself
// is imported lazily from a pinned CDN URL only when the effect will actually run.
// Skipped entirely (canvas removed, nothing downloaded) for reduced motion, no WebGL,
// or a failed import.

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
const COLS = 64;
const ROWS = 36; // 64 x 36 = 2,304 points
const SPACING = 0.7;
const BASE_DISTANCE = 14;
const OPACITY = 0.45;

const canvas = document.querySelector(".hero-bg");
const hero = canvas && canvas.closest(".hero");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function webglAvailable() {
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl2") || probe.getContext("webgl");
  if (!gl) return false;
  const lose = gl.getExtension("WEBGL_lose_context");
  if (lose) lose.loseContext();
  return true;
}

async function start() {
  if (!canvas || !hero) return;
  if (reducedMotion.matches || !webglAvailable()) { canvas.remove(); return; }

  let THREE;
  try {
    THREE = await import(THREE_URL);
  } catch (error) {
    console.warn("hero-bg: could not load Three.js, skipping.", error);
    canvas.remove();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
  } catch (error) {
    console.warn("hero-bg: WebGL renderer failed, skipping.", error);
    canvas.remove();
    return;
  }
  renderer.setClearColor(0x000000, 0);

  // Points laid out on the z = 0 plane; all motion happens in the vertex shader.
  const positions = new Float32Array(COLS * ROWS * 3);
  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      positions[i++] = (col - (COLS - 1) / 2) * SPACING;
      positions[i++] = (row - (ROWS - 1) / 2) * SPACING;
      positions[i++] = 0;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(999, 999) }, // far away until the pointer moves
    uColor: { value: new THREE.Color() },
    uOpacity: { value: OPACITY },
    uSize: { value: 2.6 },
    uPixelRatio: { value: 1 },
    uRef: { value: BASE_DISTANCE },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uSize, uPixelRatio, uRef;
      uniform vec2 uMouse;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float wave = sin(p.x * 0.35 + uTime * 0.8) * 0.5 + cos(p.y * 0.4 + uTime * 0.6) * 0.5;
        float pull = smoothstep(4.5, 0.0, distance(p.xy, uMouse));
        p.z += wave * 0.7 + pull * 1.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (1.0 + pull * 1.2) * (uRef / -mv.z);
        vAlpha = (0.35 + 0.65 * (wave * 0.5 + 0.5)) * (0.7 + pull * 0.6);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(uColor, smoothstep(0.5, 0.25, d) * vAlpha * uOpacity);
        #include <colorspace_fragment>
      }`,
  });

  const scene = new THREE.Scene();
  scene.add(new THREE.Points(geometry, material));
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);

  // --- Colours: re-read the accent whenever the theme changes -------------------------
  function readColors() {
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    try { uniforms.uColor.value.set(accent || "#2563eb"); } catch (e) { /* keep previous colour */ }
  }
  readColors();
  document.addEventListener("theme:change", readColors);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readColors);

  // --- Sizing --------------------------------------------------------------------------
  let distance = BASE_DISTANCE;
  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Narrow screens: pull the camera back so the field still fills the width.
    distance = BASE_DISTANCE * Math.max(1, 1.4 / camera.aspect);
    camera.updateProjectionMatrix();
    uniforms.uPixelRatio.value = ratio;
    uniforms.uRef.value = distance;
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  // --- Pointer: eased parallax plus a bump under the cursor ---------------------------
  const target = { x: 0, y: 0 }; // -1..1 across the hero
  const smooth = { x: 0, y: 0 };
  const hovering = { active: false, x: 0, y: 0 };
  window.addEventListener("pointermove", (event) => {
    hovering.active = true;
    hovering.x = event.clientX;
    hovering.y = event.clientY;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { hovering.active = false; });

  const ray = new THREE.Vector3();
  function mouseOnPlane(ndcX, ndcY) {
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
    if (Math.abs(ray.z) < 1e-4) return null;
    const t = -camera.position.z / ray.z;
    return t > 0 ? { x: camera.position.x + ray.x * t, y: camera.position.y + ray.y * t } : null;
  }

  // --- Render loop: runs only while the hero is on screen and the tab is visible ------
  let frame = 0;
  let last = 0;
  let inView = true;

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    uniforms.uTime.value += dt;

    const rect = canvas.getBoundingClientRect();
    if (hovering.active && rect.width > 0 && rect.height > 0) {
      target.x = ((hovering.x - rect.left) / rect.width) * 2 - 1;
      target.y = -(((hovering.y - rect.top) / rect.height) * 2 - 1);
    } else {
      target.x = 0;
      target.y = 0;
    }
    const k = 1 - Math.exp(-dt * 3);
    smooth.x += (target.x - smooth.x) * k;
    smooth.y += (target.y - smooth.y) * k;

    camera.position.set(smooth.x * 1.6, -distance * 0.72 + smooth.y * 1.0, distance * 0.7);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const hit = hovering.active ? mouseOnPlane(target.x, target.y) : null;
    if (hit) uniforms.uMouse.value.set(hit.x, hit.y);
    else uniforms.uMouse.value.set(999, 999);

    renderer.render(scene, camera);
  }

  function update() {
    const shouldRun = inView && !document.hidden && !reducedMotion.matches;
    if (shouldRun && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!shouldRun && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(hero);
  document.addEventListener("visibilitychange", update);

  // Reduced motion switched on mid-session: stop and remove everything.
  function teardown() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    renderer.dispose();
    geometry.dispose();
    material.dispose();
    canvas.remove();
  }
  reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) teardown(); });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); teardown(); });

  // First frame, then fade the canvas in.
  tick(performance.now());
  update();
  requestAnimationFrame(() => canvas.classList.add("is-ready"));
}

start();
