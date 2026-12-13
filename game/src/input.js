// Keyboard and mouse input. Keys are tracked as a held set with last-pressed
// priority so turning corners feels responsive; the mouse walks to clicked
// cells and drops chalk marks.

const KEY_DIRECTIONS = {
  ArrowUp: "north", KeyW: "north",
  ArrowRight: "east", KeyD: "east",
  ArrowDown: "south", KeyS: "south",
  ArrowLeft: "west", KeyA: "west",
};

export function createInput(canvas, handlers) {
  const held = [];
  let shift = false;
  let hoverPixel = null;

  window.addEventListener("keydown", (event) => {
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      event.preventDefault();
      if (!held.includes(direction)) held.push(direction);
      handlers.onAnyKey?.();
      return;
    }
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") shift = true;
    if (event.repeat) return;
    if (event.code === "KeyQ") handlers.onCompass?.();
    if (event.code === "KeyE") handlers.onChalk?.();
    if (event.code === "KeyR") handlers.onRestart?.();
    if (event.code === "KeyP" || event.code === "Escape") handlers.onPause?.();
    if (event.code === "KeyM") handlers.onMute?.();
    if (event.code === "Enter" || event.code === "Space") handlers.onConfirm?.();
  });

  window.addEventListener("keyup", (event) => {
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      const at = held.indexOf(direction);
      if (at >= 0) held.splice(at, 1);
    }
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") shift = false;
  });

  function toCanvasPixel(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener("mousemove", (event) => {
    hoverPixel = toCanvasPixel(event);
  });
  canvas.addEventListener("mouseleave", () => { hoverPixel = null; });
  canvas.addEventListener("click", (event) => {
    handlers.onClickCell?.(toCanvasPixel(event));
  });
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    handlers.onRightClickCell?.(toCanvasPixel(event));
  });

  return {
    intent() {
      return { direction: held.length > 0 ? held[held.length - 1] : null, sprint: shift };
    },
    hoverPixel() {
      return hoverPixel;
    },
  };
}
