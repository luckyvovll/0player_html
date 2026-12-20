"use strict";

const progressStatus = document.getElementById("progress-status");
const progressStore = "progress";
const saveKey = "main";
const saveButtons = document.querySelectorAll("[data-progress]");
let progressDb;
let saveRevision = 0;
let autoSave = false;
let latestProgress;
let queuedProgress;
let writingProgress = false;
let cameraSaveTimer;

function openProgress() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("half-player-web", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(progressStore);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database blocked"));
  });
}

function readProgress() {
  return new Promise((resolve, reject) => {
    const request = progressDb.transaction(progressStore).objectStore(progressStore).get(saveKey);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function restoreProgress(bytes) {
  const pointer = Module._game_receive_progress(bytes.byteLength);
  if (!pointer) return false;
  Module.HEAPU8.set(new Uint8Array(bytes), pointer);
  return Boolean(Module._game_restore_progress());
}

async function initProgress() {
  try {
    progressDb = await openProgress();
    const saved = await readProgress();
    if (saved) {
      saveRevision = saved.revision;
      if (!(saved.bytes instanceof ArrayBuffer) || !restoreProgress(saved.bytes)) {
        progressStatus.textContent = "此浏览器的存档无法读取，已从起点打开。";
      } else {
        latestProgress = saved.bytes;
        progressStatus.textContent = "已恢复此浏览器的进度。";
      }
    }
    autoSave = true;
    progressDb.onversionchange = () => {
      autoSave = false;
      progressDb.close();
      progressStatus.textContent = "请刷新网页以继续自动存档。";
    };
  } catch {
    progressStatus.textContent = "浏览器无法保存进度，你仍可手动导出存档。";
  }
}

function captureProgress() {
  const length = Module._game_progress_size();
  if (!length) return;
  const pointer = Module._game_progress_data();
  latestProgress = Module.HEAPU8.slice(pointer, pointer + length).buffer;
  return latestProgress;
}

function writeProgress(bytes) {
  return new Promise((resolve, reject) => {
    const transaction = progressDb.transaction(progressStore, "readwrite");
    const store = transaction.objectStore(progressStore);
    const current = store.get(saveKey);
    const nextRevision = saveRevision + 1;
    let conflict = false;
    current.onsuccess = () => {
      conflict = (current.result?.revision ?? 0) !== saveRevision;
      if (!conflict) store.put({revision: nextRevision, bytes}, saveKey);
    };
    transaction.oncomplete = () => {
      if (!conflict) saveRevision = nextRevision;
      resolve(!conflict);
    };
    transaction.onabort = () => reject(transaction.error);
  });
}

async function saveProgress() {
  if (!autoSave || writingProgress) return;
  writingProgress = true;
  try {
    while (autoSave && queuedProgress) {
      const bytes = queuedProgress;
      queuedProgress = undefined;
      if (await writeProgress(bytes)) {
        progressStatus.textContent = "进度已保存到此浏览器。";
      } else {
        autoSave = false;
        progressStatus.textContent = "另一个标签页已更新存档。请导出本页进度，或刷新读取最新存档。";
      }
    }
  } catch {
    autoSave = false;
    progressStatus.textContent = "自动存档失败，你仍可手动导出进度。";
  } finally {
    writingProgress = false;
  }
}

function queueProgress() {
  clearTimeout(cameraSaveTimer);
  cameraSaveTimer = undefined;
  if (!ready || !autoSave) return;
  const bytes = captureProgress();
  if (!bytes) return;
  queuedProgress = bytes;
  void saveProgress();
}

function onProgressChanged(boardChanged) {
  if (!ready || !autoSave) return;
  if (boardChanged) {
    queueProgress();
  } else {
    clearTimeout(cameraSaveTimer);
    cameraSaveTimer = setTimeout(queueProgress, 250);
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && cameraSaveTimer) queueProgress();
});

document.getElementById("export-progress").addEventListener("click", () => {
  const bytes = captureProgress() ?? latestProgress;
  if (!bytes) {
    progressStatus.textContent = "请等棋块停稳后再导出。";
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], {type: "application/octet-stream"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "0.5players.0psave";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});

const importInput = document.getElementById("import-file");
document.getElementById("import-progress").addEventListener("click", () => importInput.click());
importInput.addEventListener("change", async () => {
  const [file] = importInput.files;
  importInput.value = "";
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    progressStatus.textContent = "无法导入，此文件超过存档大小限制。";
    return;
  }
  try {
    const bytes = await file.arrayBuffer();
    if (!window.confirm("导入会替换当前进度。继续吗？")) return;
    if (!restoreProgress(bytes)) throw new Error("Invalid save");
    latestProgress = bytes;
    progressStatus.textContent = "已导入存档。";
    queueProgress();
  } catch {
    progressStatus.textContent = "无法导入，此文件不是有效的当前关卡存档。";
  }
});

document.getElementById("restart-progress").addEventListener("click", () => {
  if (!window.confirm("重新开始会清空本局进度和撤销记录。继续吗？")) return;
  Module._game_restart();
  latestProgress = captureProgress();
  progressStatus.textContent = "已重新开始。";
  queueProgress();
});
