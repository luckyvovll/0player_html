"use strict";

const canvas = document.getElementById("canvas");
const statusMessage = document.getElementById("status");
const board = canvas.parentElement;
const help = document.getElementById("help");
const points = new Map();
const dragThreshold = 8;

let ready = false;
let gesture = null;

function showGameError() {
  ready = false;
  statusMessage.hidden = false;
  statusMessage.textContent = "棋盘无法加载。请用支持 WebGL 2 的浏览器打开，或重新加载页面。";
  for (const button of document.querySelectorAll("[data-view], [data-move], [data-history], [data-progress]")) {
    button.disabled = true;
  }
}

// The Emscripten loader reads Module before starting the game.
var Module = {
  canvas,
  locateFile(path, prefix) { return `${prefix}${path}?v=2`; },
  onAbort: showGameError,
  onGameError: showGameError,
  onProgressChanged,
  async onGameReady() {
    await initProgress();
    ready = true;
    resizeBoard();
    statusMessage.hidden = true;
    for (const button of document.querySelectorAll("[data-view], [data-move], [data-history], [data-progress]")) {
      button.disabled = false;
    }
  },
};

window.addEventListener("error", (event) => {
  if (event.target instanceof HTMLScriptElement && event.target.src &&
      new URL(event.target.src).pathname.endsWith("/game.js")) {
    showGameError();
  }
}, true);
canvas.addEventListener("webglcontextlost", showGameError);

function resizeBoard() {
  const {clientWidth, clientHeight} = board;
  if (ready && clientWidth && clientHeight &&
      (canvas.width !== clientWidth || canvas.height !== clientHeight)) {
    Module._game_resize(clientWidth, clientHeight);
  }
}

new ResizeObserver(resizeBoard).observe(board);

document.getElementById("show-help").addEventListener("click", () => help.showModal());
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => Module._game_view(Number(button.dataset.view)));
}
for (const button of document.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => Module._game_move(Number(button.dataset.move)));
}
for (const button of document.querySelectorAll("[data-history]")) {
  button.addEventListener("click", () => Module._game_history(Number(button.dataset.history)));
}

function position(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}

function pinchMetrics() {
  const [first, second] = points.values();
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    distance: Math.max(8, Math.hypot(first.x - second.x, first.y - second.y)),
  };
}

canvas.addEventListener("pointerdown", (event) => {
  if (!ready || event.pointerType === "mouse") return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  const point = position(event);
  points.set(event.pointerId, point);
  if (points.size === 1) {
    gesture = {type: "tap", start: point, last: point, onTile: Module._game_has_tile(point.x, point.y)};
  } else if (points.size === 2) {
    if (gesture.type === "tile") Module._game_cancel_drag();
    gesture = {type: "pinch", last: pinchMetrics()};
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!ready || !points.has(event.pointerId)) return;
  const point = position(event);
  points.set(event.pointerId, point);
  if (gesture.type === "pinch") {
    if (points.size < 2) return;
    const next = pinchMetrics();
    const last = gesture.last;
    Module._game_gesture(last.x, last.y, next.x, next.y, next.distance / last.distance);
    gesture.last = next;
    return;
  }

  if (gesture.type === "tap") {
    const {start} = gesture;
    if (Math.hypot(point.x - start.x, point.y - start.y) < dragThreshold) return;
    gesture.type = gesture.onTile ? "tile" : "pan";
    if (gesture.type === "tile") Module._game_select(start.x, start.y);
  }

  if (gesture.type === "tile") {
    Module._game_drag(point.x, point.y);
  } else {
    Module._game_gesture(gesture.last.x, gesture.last.y, point.x, point.y, 1);
  }
  gesture.last = point;
});

function endPointer(event) {
  if (!points.delete(event.pointerId)) return;
  if (ready && event.type === "pointerup" && gesture.type === "tap") {
    Module._game_select(gesture.start.x, gesture.start.y);
  } else if (ready && event.type !== "pointerup" && gesture.type === "tile") {
    Module._game_cancel_drag();
  }
  if (!points.size) {
    gesture = null;
  } else if (points.size >= 2) {
    gesture.last = pinchMetrics();
  }
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("lostpointercapture", endPointer);
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("wheel", (event) => event.preventDefault(), {passive: false});
