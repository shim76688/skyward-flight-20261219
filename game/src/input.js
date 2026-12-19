// input.js — keyboard + mouse. ArrowUp climbs (casual scheme), A/D or
// Left/Right bank, W/S work the throttle, holding the mouse steers
// toward the pointer, the wheel trims throttle.
export function makeInput(canvas) {
  const keys = new Set();
  const state = {
    pitch: 0, roll: 0, throttle: 0, brake: false,
    dropPressed: false, cameraPressed: false, pausePressed: false,
    restartPressed: false, mutePressed: false, menuPressed: false,
    missionPick: -1, mouseDown: false, mouseX: 0, mouseY: 0, wheel: 0,
    anyKey: false,
  };
  const prevent = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
  addEventListener('keydown', (e) => {
    if (prevent.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code); state.anyKey = true;
    if (e.code === 'Space') state.dropPressed = true;
    if (e.code === 'KeyC') state.cameraPressed = true;
    if (e.code === 'KeyP') state.pausePressed = true;
    if (e.code === 'KeyR') state.restartPressed = true;
    if (e.code === 'KeyM') state.mutePressed = true;
    if (e.code === 'Escape') state.menuPressed = true;
    if (e.code >= 'Digit1' && e.code <= 'Digit4') state.missionPick = Number(e.code.slice(5)) - 1;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => {
    state.mouseDown = true; state.anyKey = true;
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) / r.width;
    state.mouseY = (e.clientY - r.top) / r.height;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) / r.width;
    state.mouseY = (e.clientY - r.top) / r.height;
  });
  canvas.addEventListener('pointerup', () => { state.mouseDown = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.wheel += e.deltaY < 0 ? 0.08 : -0.08;
  }, { passive: false });

  state.poll = () => {
    let pitch = 0, roll = 0, throttle = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttle += 1;
    if (keys.has('KeyS') || keys.has('ControlLeft')) throttle -= 1;
    if (state.mouseDown) {
      roll += Math.max(-1, Math.min(1, (state.mouseX - 0.5) * 2.6));
      pitch += Math.max(-1, Math.min(1, (0.5 - state.mouseY) * 2.4));
    }
    state.pitch = Math.max(-1, Math.min(1, pitch));
    state.roll = Math.max(-1, Math.min(1, roll));
    state.throttle = throttle;
    state.brake = keys.has('KeyB');
    return state;
  };
  state.consumeEdges = () => {
    state.dropPressed = state.cameraPressed = state.pausePressed = false;
    state.restartPressed = state.mutePressed = state.menuPressed = false;
    state.missionPick = -1; state.wheel = 0;
  };
  return state;
}
