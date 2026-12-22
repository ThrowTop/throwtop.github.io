const SPACING = 26;
const NEEDLE = 6.5;
const REACH = 165;
const CORE = 46;
const CULL = 1100;
const EARTH = { x: 0.1, y: -0.045 };

const KEY_ROWS = [
  "Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 Delete",
  "Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Home",
  "Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash PageUp",
  "CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter PageDown",
  "ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight ArrowUp End",
  "ControlLeft MetaLeft AltLeft Space AltRight ControlRight ArrowLeft ArrowDown ArrowRight",
];
const keyPositions = new Map(KEY_ROWS.flatMap((row, y) => {
  const codes = row.split(" ");
  return codes.map((code, x) => [code, { x: (x + 0.5) / codes.length, y: (y + 0.75) / (KEY_ROWS.length + 0.5) }]);
}));

const VERTEX = `#version 300 es
in vec2 corner;
in vec2 origin;
in vec3 needle;
uniform vec2 viewport;
uniform vec3 column;
out vec2 shape;
out float glow;
out float dim;
void main() {
  vec2 along = needle.xy;
  vec2 point = origin + along * corner.x * ${NEEDLE.toFixed(1)} + vec2(-along.y, along.x) * corner.y * 1.5;
  gl_Position = vec4(point / viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  shape = corner;
  glow = needle.z;
  float outside = max(column.x - origin.x, origin.x - column.y);
  dim = mix(column.z, 1.0, smoothstep(0.0, 130.0, outside));
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 shape;
in float glow;
in float dim;
uniform float density;
out vec4 color;
void main() {
  float edge = clamp((1.0 - abs(shape.y)) * 1.5 * density, 0.0, 1.0) * 0.8;
  float north = smoothstep(-1.0, 1.0, shape.x);
  vec3 tint = mix(vec3(0.62, 0.60, 0.56), vec3(1.0, 0.36, 0.18), smoothstep(0.08, 0.5, glow));
  float alpha = edge * dim * mix(0.12, 0.85, glow) * mix(0.3, 1.0, north);
  color = vec4(tint * alpha, alpha);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  return program;
}

export function setupMagnetField(canvas, article) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "low-power" });
  const program = gl && createProgram(gl);
  if (!program) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const uniform = (name) => gl.getUniformLocation(program, name);
  const viewportUniform = uniform("viewport");
  const columnUniform = uniform("column");
  const densityUniform = uniform("density");
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function attribute(name, size, divisor) {
    const buffer = gl.createBuffer();
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(location, divisor);
    return buffer;
  }
  const cornerBuffer = attribute("corner", 2, 0);
  const originBuffer = attribute("origin", 2, 1);
  const needleBuffer = attribute("needle", 3, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  let width = 0; let height = 0; let count = 0;
  let origins; let angles; let spins; let glows; let needles;
  let sections = [];
  const keys = new Map();
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, strength: 0, target: 0 };

  function measure() {
    const box = article.getBoundingClientRect();
    const margin = Math.max(box.left, 0);
    const inset = Math.max(margin * 0.46, 8);
    sections = [...article.querySelectorAll("h1, h2")].map((heading, index) => {
      const rect = heading.getBoundingClientRect();
      return {
        x: index % 2 ? inset : width - inset,
        y: rect.top + window.scrollY + rect.height / 2,
        angle: index * 2.1 + 0.6,
        turn: index % 2 ? 0.1 : -0.1,
        strength: index ? 1 : 1.5,
      };
    });
    gl.uniform3f(columnUniform, box.left - 12, box.right + 12, margin > 120 ? 0.2 : 0.3);
  }

  function resize() {
    const nextWidth = document.documentElement.clientWidth;
    const nextHeight = window.innerHeight;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    if (nextWidth !== width || nextHeight > height || nextHeight < height - 160 || canvas.width !== Math.round(width * density)) {
      width = nextWidth; height = nextHeight;
      canvas.width = Math.round(width * density); canvas.height = Math.round(height * density);
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(viewportUniform, width, height);
      gl.uniform1f(densityUniform, density);
      const columns = Math.ceil(width / SPACING) + 1;
      const rows = Math.ceil(height / SPACING) + 1;
      const left = (width - (columns - 1) * SPACING) / 2;
      count = columns * rows;
      origins = new Float32Array(count * 2);
      angles = new Float32Array(count).fill(Math.atan2(EARTH.y, EARTH.x));
      spins = new Float32Array(count);
      glows = new Float32Array(count);
      needles = new Float32Array(count * 3);
      for (let index = 0; index < count; index += 1) {
        origins[index * 2] = left + (index % columns) * SPACING;
        origins[index * 2 + 1] = Math.floor(index / columns) * SPACING + SPACING / 2;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, originBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, origins, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, needleBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, needles.byteLength, gl.DYNAMIC_DRAW);
    }
    measure();
  }

  function collectMagnets(seconds, fade) {
    const magnets = [];
    const add = (x, y, angle, strength) => {
      if (strength < 0.002 || y < -CULL || y > height + CULL) return;
      magnets.push({ x, y, mx: Math.cos(angle) * strength, my: Math.sin(angle) * strength });
    };
    for (const section of sections) {
      add(section.x, section.y - window.scrollY, section.angle + seconds * section.turn, section.strength * fade);
    }
    add(pointer.x, pointer.y, -Math.PI / 2, pointer.strength * 0.5);
    for (const key of keys.values()) add(key.x * width, key.y * height, Math.PI / 2, key.depth * 0.9);
    return magnets;
  }

  function step(delta, magnets, settle) {
    const ease = settle ? 1 : 1 - Math.exp(-delta * 9);
    const damping = Math.exp(-delta * 5.5);
    for (let index = 0; index < count; index += 1) {
      let fieldX = EARTH.x; let fieldY = EARTH.y;
      for (const magnet of magnets) {
        const dx = origins[index * 2] - magnet.x;
        const dy = origins[index * 2 + 1] - magnet.y;
        const square = dx * dx + dy * dy + CORE * CORE;
        const falloff = (REACH * REACH) / square;
        const projection = (2 * (magnet.mx * dx + magnet.my * dy)) / square;
        fieldX += (projection * dx - magnet.mx) * falloff;
        fieldY += (projection * dy - magnet.my) * falloff;
      }
      const field = Math.hypot(fieldX, fieldY) || 1e-6;
      const saturation = field / (field + 1.3);
      if (settle) angles[index] = Math.atan2(fieldY, fieldX);
      else {
        const torque = (fieldY * Math.cos(angles[index]) - fieldX * Math.sin(angles[index])) / field;
        spins[index] = (spins[index] + torque * (18 + 110 * saturation) * delta) * damping;
        angles[index] += spins[index] * delta;
      }
      glows[index] += (saturation * saturation - glows[index]) * ease;
      needles[index * 3] = Math.cos(angles[index]);
      needles[index * 3 + 1] = Math.sin(angles[index]);
      needles[index * 3 + 2] = glows[index];
    }
  }

  function draw() {
    gl.bindBuffer(gl.ARRAY_BUFFER, needleBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, needles);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  const drawStill = () => { step(0, collectMagnets(0, 1), true); draw(); };
  const update = () => { resize(); if (reducedMotion) drawStill(); };
  update();
  window.addEventListener("resize", update, { passive: true });
  new ResizeObserver(update).observe(article);
  if (reducedMotion) return;

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    pointer.targetX = event.clientX; pointer.targetY = event.clientY;
    if (pointer.strength < 0.01) { pointer.x = pointer.targetX; pointer.y = pointer.targetY; }
    pointer.target = 1;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.target = 0; });
  window.addEventListener("keydown", (event) => {
    const position = keyPositions.get(event.code);
    if (!position || event.repeat) return;
    const key = keys.get(event.code) ?? { ...position, depth: 0 };
    key.held = true; key.until = performance.now() + 110;
    keys.set(event.code, key);
  });
  window.addEventListener("keyup", (event) => {
    const key = keys.get(event.code);
    if (key) key.held = false;
  });
  window.addEventListener("blur", () => { for (const key of keys.values()) key.held = false; });

  let start; let previous;
  function animate(now) {
    start ??= now;
    const delta = Math.min((now - (previous ?? now)) / 1000, 1 / 30);
    previous = now;
    const follow = 1 - Math.exp(-delta * 10);
    pointer.x += (pointer.targetX - pointer.x) * follow;
    pointer.y += (pointer.targetY - pointer.y) * follow;
    pointer.strength += (pointer.target - pointer.strength) * (1 - Math.exp(-delta * 4));
    for (const [code, key] of keys) {
      const pressed = key.held || now < key.until;
      key.depth += ((pressed ? 1 : 0) - key.depth) * (1 - Math.exp(-delta * (pressed ? 22 : 7)));
      if (!pressed && key.depth < 0.002) keys.delete(code);
    }
    const seconds = (now - start) / 1000;
    const progress = Math.min(seconds / 1.8, 1);
    step(delta, collectMagnets(seconds, progress * progress * (3 - 2 * progress)), false);
    draw();
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
