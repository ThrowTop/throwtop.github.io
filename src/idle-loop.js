const IDLE_AFTER = 4000;
const SLEEP_AFTER = 12000;

// Calls frame(clock, delta) in milliseconds. Without input the clock eases to a stop, then the loop sleeps until wake().
export function runUntilIdle(frame) {
  let clock = 0; let speed = 1; let previous; let lastInput = performance.now(); let running = false;

  function tick(now) {
    const delta = Math.min(Math.max(now - (previous ?? now), 0), 1000 / 30);
    previous = now;
    const idle = now - lastInput;
    speed += ((idle > IDLE_AFTER ? 0 : 1) - speed) * (1 - Math.exp(-delta / 800));
    clock += delta * speed;
    frame(clock, delta);
    if (idle > SLEEP_AFTER) { running = false; previous = undefined; return; }
    requestAnimationFrame(tick);
  }

  function wake() {
    lastInput = performance.now();
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  }

  for (const type of ["pointermove", "scroll", "keydown", "keyup", "resize", "blur"]) window.addEventListener(type, wake, { passive: true });
  document.documentElement.addEventListener("pointerleave", wake);
  wake();
  return wake;
}
