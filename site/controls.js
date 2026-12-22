"use strict";

const canvas = document.getElementById("canvas");
const statusPanel = document.getElementById("status");
const statusMessage = document.getElementById("status-message");
const reloadButton = document.getElementById("reload-game");
const board = canvas.parentElement;
const help = document.getElementById("help");
const points = new Map();
const dragThreshold = 8;
const tileDragGrace = 100; // Briefly favor a second finger over starting a tile move.
const runtimeVersion = "6";
const graphicsHelp = "当前浏览器无法创建 WebGL 2 图形环境。桌面端可检查浏览器的图形加速是否开启，重启浏览器后再试，或换一个更新版浏览器。";

let ready = false;
let gesture = null;
let startupFailed = false;
let graphicsUnavailable = false;

function showGameError(message) {
  if (startupFailed) return;
  startupFailed = true;
  ready = false;
  statusPanel.hidden = false;
  statusMessage.textContent = message;
  reloadButton.hidden = false;
  for (const button of document.querySelectorAll("[data-view], [data-move], [data-history], [data-progress]")) {
    button.disabled = true;
  }
}

reloadButton.addEventListener("click", () => location.reload());

// Some desktop graphics configurations can only create the context without
// anti-aliasing or on the low-power GPU. Retry on the game canvas only.
const originalGameContext = canvas.getContext.bind(canvas);
canvas.getContext = function (type, attributes) {
  const context = originalGameContext(type, attributes);
  if (type !== "webgl2" || context) return context;
  const fallback = originalGameContext(type, {...attributes, antialias: false, powerPreference: "low-power"});
  graphicsUnavailable = !fallback;
  if (!fallback) showGameError(graphicsHelp);
  return fallback;
};

// The Emscripten loader reads Module before starting the game.
var Module = {
  canvas,
  locateFile(path, prefix) { return `${prefix}${path}?v=${runtimeVersion}`; },
  onAbort() {
    showGameError(graphicsUnavailable ? graphicsHelp : "游戏运行组件启动失败。请更新或重启浏览器后重试。");
  },
  onGameError() {
    showGameError(graphicsUnavailable ? graphicsHelp : "棋盘初始化失败，不一定是浏览器不支持。请尝试重新加载。");
  },
  onProgressChanged,
  async onGameReady() {
    await initProgress();
    if (startupFailed) return;
    ready = true;
    resizeBoard();
    statusPanel.hidden = true;
    for (const button of document.querySelectorAll("[data-view], [data-move], [data-history], [data-progress]")) {
      button.disabled = false;
    }
  },
};

async function fetchGameFile(filename, label) {
  try {
    const response = await fetch(Module.locateFile(filename, ""));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } catch {
    showGameError(`${label}加载失败。请检查网络或浏览器的内容拦截设置，再重新加载。`);
    return null;
  }
}

async function startGame() {
  if (location.protocol === "file:") {
    showGameError("直接打开本地 HTML 无法加载游戏文件。请通过网页版网址或本地 HTTP 服务打开。");
    return;
  }
  if (typeof WebAssembly === "undefined") {
    showGameError("当前浏览器没有启用 WebAssembly。请使用支持 WebAssembly 的浏览器打开。");
    return;
  }
  if (typeof WebGL2RenderingContext === "undefined") {
    showGameError(graphicsHelp);
    return;
  }
  // Pass fully downloaded bytes to the stock runtime so startup does not
  // depend on streaming Response bodies or WebAssembly streaming support.
  const [data, wasm] = await Promise.all([
    fetchGameFile("game.data", "棋盘资源"),
    fetchGameFile("game.wasm", "游戏运行组件"),
  ]);
  if (!data || !wasm || startupFailed) return;
  Module.wasmBinary = new Uint8Array(wasm);
  Module.getPreloadedPackage = (_name, expectedSize) => {
    if (data.byteLength !== expectedSize) {
      showGameError("棋盘资源不完整或版本不一致。请重新加载网页。");
      throw new Error("Unexpected game.data size");
    }
    return data;
  };
  const script = document.createElement("script");
  script.src = Module.locateFile("game.js", "");
  script.addEventListener("error", () => {
    showGameError("游戏脚本加载失败。请检查网络或浏览器的内容拦截设置，再重新加载。");
  });
  document.body.append(script);
}

canvas.addEventListener("webglcontextlost", () => {
  showGameError("浏览器与图形设备的连接已中断。请重新加载；上次已保存的进度会保留。");
});

function resizeBoard() {
  const {clientWidth, clientHeight} = board;
  if (ready && clientWidth && clientHeight &&
      (canvas.width !== clientWidth || canvas.height !== clientHeight)) {
    Module._game_resize(clientWidth, clientHeight);
  }
}

if (typeof ResizeObserver === "function") {
  new ResizeObserver(resizeBoard).observe(board);
} else {
  window.addEventListener("resize", resizeBoard);
}

document.getElementById("show-help").addEventListener("click", () => help.showModal());
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => Module._game_view(Number(button.dataset.view)));
}
for (const button of document.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => Module._game_move(Number(button.dataset.move)));
}
const undoButton = document.querySelector('[data-history="0"]');
const undoHoldDelay = 1000;
const undoRepeatInterval = 180;
let undoPointer = null;
let undoHoldTimer;
let undoRepeatTimer;
let suppressUndoClick = false;

function undoOnce() {
  if (ready && !undoButton.disabled) Module._game_history(0);
}

function stopUndoHold(event) {
  if (undoPointer === null || (event?.pointerId != null && event.pointerId !== undoPointer)) return;
  clearTimeout(undoHoldTimer);
  clearInterval(undoRepeatTimer);
  undoPointer = null;
  if (event?.type !== "pointerup") suppressUndoClick = true;
}

undoButton.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0 || undoPointer !== null || undoButton.disabled) return;
  suppressUndoClick = false;
  undoPointer = event.pointerId;
  undoButton.setPointerCapture(event.pointerId);
  undoHoldTimer = setTimeout(() => {
    suppressUndoClick = true;
    undoOnce();
    undoRepeatTimer = setInterval(undoOnce, undoRepeatInterval);
  }, undoHoldDelay);
});
undoButton.addEventListener("pointermove", (event) => {
  if (event.pointerId !== undoPointer) return;
  const rect = undoButton.getBoundingClientRect();
  const slop = 12;
  if (event.clientX < rect.left - slop || event.clientX > rect.right + slop ||
      event.clientY < rect.top - slop || event.clientY > rect.bottom + slop) stopUndoHold(event);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  undoButton.addEventListener(type, stopUndoHold);
}
undoButton.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("blur", stopUndoHold);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopUndoHold();
});
undoButton.addEventListener("click", (event) => {
  if (event.detail === 0 || !suppressUndoClick) undoOnce();
});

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

function activateTileDrag(pending) {
  if (!ready || gesture !== pending || points.size !== 1 || pending.type !== "tile-pending") return;
  clearTimeout(pending.timer);
  pending.type = "tile";
  // Clicking one of the selected tiles preserves the existing multi-selection.
  Module._game_select(pending.start.x, pending.start.y);
  Module._game_drag(pending.last.x, pending.last.y);
}

// The web runtime maps legacy touch events to mouse presses. Pointer Events
// below already handle touch: forwarding both would select on finger-down
// before a pan or pinch can be distinguished from a tap.
for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
  canvas.addEventListener(type, (event) => {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }, {capture: true, passive: false});
}

canvas.addEventListener("pointerdown", (event) => {
  if (!ready || event.pointerType === "mouse") return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  const point = position(event);
  points.set(event.pointerId, point);
  if (points.size === 1) {
    gesture = {type: "tap", start: point, last: point};
  } else if (points.size === 2) {
    if (gesture.type === "tile-pending") clearTimeout(gesture.timer);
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
    if (Module._game_has_tile(start.x, start.y)) {
      gesture.type = "tile-pending";
      gesture.last = point;
      const pending = gesture;
      pending.timer = setTimeout(() => activateTileDrag(pending), tileDragGrace);
      return;
    }
    gesture.type = "pan";
  }

  if (gesture.type === "tile-pending") {
    gesture.last = point;
    return;
  }

  if (gesture.type === "tile") {
    Module._game_drag(point.x, point.y);
  } else {
    Module._game_gesture(gesture.last.x, gesture.last.y, point.x, point.y, 1);
  }
  gesture.last = point;
});

function endPointer(event) {
  if (!points.has(event.pointerId)) return;
  if (ready && event.type === "pointerup" && points.size === 1) {
    const point = position(event);
    if (gesture.type === "tap") {
      const {start} = gesture;
      if (Math.hypot(point.x - start.x, point.y - start.y) < dragThreshold) {
        Module._game_select(start.x, start.y);
      } else if (Module._game_has_tile(start.x, start.y)) {
        // A very short swipe may end before a pointermove comes through.
        Module._game_select(start.x, start.y);
        Module._game_drag(point.x, point.y);
      } else {
        Module._game_gesture(start.x, start.y, point.x, point.y, 1);
      }
    } else if (gesture.type === "tile-pending") {
      // Do not make a fast single-finger swipe wait for the grace timer.
      gesture.last = point;
      activateTileDrag(gesture);
    }
  } else if (ready && event.type !== "pointerup" && gesture.type === "tile") {
    Module._game_cancel_drag();
  }
  if (gesture.type === "tile-pending") clearTimeout(gesture.timer);
  points.delete(event.pointerId);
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

startGame();
