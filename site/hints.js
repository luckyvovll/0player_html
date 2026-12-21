"use strict";

// Source: the HINTS directory distributed with 0PLAYER (CC BY 4.0).
const officialHints = [
  {
    zh: "温室 · 左下",
    en: "CONSERVATORY (bottom left)",
    groups: [
      ["pow", 3,
        "供电：未点亮的导线接通电源时会亮起来。已点亮的导线与电源断开时会熄灭。",
        "POWER: If unlit wire becomes connected to a power source, it becomes lit. Additionally, if a lit wire becomes disconnected from a power source, it becomes unlit."],
    ],
  },
  {
    zh: "发电厂 · 下方中央",
    en: "POWER PLANTS (bottom middle)",
    groups: [
      ["cap", 3,
        "电容：未点亮的导线回路由另一个通电的电源点亮后，即使与该电源断开，也会保持点亮。",
        "CAPACITORS: When an unlit loop of wire becomes lit by another lit power source, it remains lit if disconnected from the other power source."],
      ["lar", 3,
        "大型电容：电容机制适用于任何连续闭合的导线回路。",
        "LARGE CAPACITOR: The CAPACITOR mechanic applies to any continuous loop of wire."],
      ["cont", 2,
        "连续性：电力连续流动，因此电容可能在棋块移动到一半时断开连接。",
        "CONTINUITY: Power flows continuously, so CAPACITORs may become disconnected in the middle of a tile movement."],
    ],
  },
  {
    zh: "岩石花园 · 左上",
    en: "ROCK GARDENS (top left)",
    groups: [
      ["mulp", 2,
        "连续推动：选中的棋块可以推动移动路径上的其他棋块，数量不限。",
        "MULTIPUSH: Selected tiles can push an unlimited amount of other tiles in their movement path."],
    ],
  },
  {
    zh: "水培区 · 左侧中央",
    en: "HYDROPONICS (middle left)",
    groups: [
      ["ins", 2,
        "绝缘：电力无法通过被覆盖的导线。",
        "INSULATION: Power cannot flow through covered wire."],
      ["fla", 3,
        "闪烁：电力连续流动，即使棋块正在移动也是如此。",
        "FLASHING: Power flows continuously, even during a tile's movement."],
    ],
  },
  {
    zh: "树篱迷宫 · 右侧中央",
    en: "HEDGE MAZE (middle right)",
    groups: [
      ["gat", 2,
        "闸门：电力无法穿过关闭的闸门。",
        "GATES: Power cannot flow through a closed gate."],
      ["spl", 4,
        "分割：如果闸门在一个由多个方格拼成的棋块上关闭，就会把它切成几块。",
        "SPLITTING: If a gate is closed on top of a polyomino, it will split it into multiple pieces."],
      ["pri", 2,
        "优先顺序：如果棋块移动导致闸门失去电力，棋块会先完成移动，闸门随后才关闭。",
        "PRIORITY: When a tile movement causes a gate to lose power, the tile will finish moving before the gate closes."],
    ],
  },
  {
    zh: "真菌实验室 · 右下",
    en: "MYCOLOGY LAB (bottom right)",
    groups: [
      ["muls", 5,
        "多选：如果一个选中的棋块被分割，分成的各块都会保持选中。",
        "MULTISELECT: If a piece is split while selected, the split pieces will remain selected."],
    ],
  },
  {
    zh: "外星植物区 · 右上",
    en: "EXOBOTANICALS (top right)",
    groups: [
      ["mat", 3,
        "材料：未点亮的材料接上电源时会亮起来，断开电源时会熄灭。",
        "MATERIAL: Unlit Material is lit up when connected to a power source, and becomes unlit if disconnected."],
      ["matc", 3,
        "材料电容：电容机制也适用于材料。",
        "MATERIAL CAPACITORS: CAPACITOR mechanics apply to Material as well."],
      ["col", 2,
        "失效：如果电容无法再形成连续闭合的回路，它就不能再独立维持通电。",
        "COLLAPSE: If a capacitor ceases to form a continuous loop, it can no longer remain powered independently."],
    ],
  },
  {
    zh: "宇宙",
    en: "COSMOS (0PLAYER.png)",
    groups: [
      ["sunflower", 0, "向日葵：点亮中央的核心（心脏）。", "SUNFLOWER: Light the central heart."],
      ["moonflower", 0, "月之花：点亮所有核心（心脏）。", "MOONFLOWER: Light all hearts."],
    ],
  },
];

const hintsDialog = document.getElementById("hints");
const spoilerDialog = document.getElementById("spoiler-confirm");
const spoilerDescription = document.getElementById("spoiler-description");
const hintRegions = document.getElementById("hint-regions");
const hintIndex = document.getElementById("hint-index");
const hintDetail = document.getElementById("hint-detail");
const hintDetailTitle = document.getElementById("hint-detail-title");
const hintDetailEnglish = document.getElementById("hint-detail-english");
const hintDetailBody = document.getElementById("hint-detail-body");
const backToRegions = document.getElementById("back-to-hint-regions");
const unlockedRegions = new Set();
let pendingSpoiler = null;
let activeButton = null;
let indexScroll = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function hintImage(filename, label) {
  const link = element("a", "hint-image");
  link.href = `hint-media/${filename}.png`;
  link.target = "_blank";
  link.rel = "noopener";
  link.setAttribute("aria-label", `${label}（在新标签页打开原图）`);
  const image = element("img");
  image.src = link.href;
  image.alt = label;
  image.loading = "lazy";
  link.append(image);
  return link;
}

function showDetail(entry, button) {
  indexScroll = hintsDialog.scrollTop;
  activeButton = button;
  hintDetailTitle.textContent = entry.zh;
  hintDetailEnglish.textContent = entry.en;
  hintDetailBody.replaceChildren();

  if (entry.groups) {
    for (const [index, [id, frames, zh, en]] of entry.groups.entries()) {
      const group = element("section", "hint-group");
      const colon = zh.indexOf("：");
      group.append(
        element("h4", "", `${index + 1}. ${colon < 0 ? zh : zh.slice(0, colon)}`),
        element("p", "", colon < 0 ? zh : zh.slice(colon + 1)),
      );
      const original = element("p", "hint-original", en);
      original.lang = "en";
      group.append(original);
      if (frames) {
        const gallery = element("div", "hint-gallery");
        for (let frame = 1; frame <= frames; frame++) {
          gallery.append(hintImage(`${id}_${frame}`, `${entry.zh} · 提示 ${index + 1} · 图 ${frame}`));
        }
        group.append(gallery);
      }
      hintDetailBody.append(group);
    }
  } else {
    hintDetailBody.append(hintImage("labels", "开发者标注了谜题名称的完整地图"));
  }

  hintIndex.hidden = true;
  hintDetail.hidden = false;
  hintsDialog.scrollTop = 0;
  hintDetailTitle.focus({preventScroll: true});
}

const mapEntry = {zh: "标注地图", en: "ANNOTATED MAP"};
for (const entry of [...officialHints, mapEntry]) {
  const button = element("button", "hint-region");
  button.type = "button";
  button.setAttribute("aria-controls", "hint-detail");
  const labels = element("span", "hint-region-label");
  const english = element("small", "", entry.en);
  english.lang = "en";
  labels.append(element("span", "", entry.zh), english);
  const indicator = element("span", "hint-region-count", entry.groups ? `${entry.groups.length} 条 ›` : "查看 ›");
  indicator.setAttribute("aria-hidden", "true");
  button.append(labels, indicator);
  button.addEventListener("click", () => {
    if (unlockedRegions.has(entry)) {
      showDetail(entry, button);
      return;
    }
    pendingSpoiler = {entry, button};
    spoilerDescription.textContent = entry.groups
      ? `「${entry.zh}」的文字和配图会一起显示，可能透露这一带的解谜机制。`
      : "完整地图标注了谜题名称和位置，可能透露尚未探索的内容。";
    spoilerDialog.returnValue = "cancel";
    spoilerDialog.showModal();
  });
  hintRegions.append(button);
}

function showIndex(restoreFocus) {
  hintDetail.hidden = true;
  hintDetailBody.replaceChildren();
  hintIndex.hidden = false;
  hintsDialog.scrollTop = restoreFocus ? indexScroll : 0;
  if (restoreFocus) activeButton?.focus({preventScroll: true});
  activeButton = null;
}

backToRegions.addEventListener("click", () => showIndex(true));
document.getElementById("show-hints").addEventListener("click", () => {
  showIndex(false);
  hintsDialog.showModal();
  hintsDialog.scrollTop = 0;
});
hintsDialog.addEventListener("close", () => {
  unlockedRegions.clear();
  pendingSpoiler = null;
  showIndex(false);
});
spoilerDialog.addEventListener("close", () => {
  if (spoilerDialog.returnValue === "reveal" && pendingSpoiler && hintsDialog.open) {
    const {entry, button} = pendingSpoiler;
    unlockedRegions.add(entry);
    showDetail(entry, button);
  }
  pendingSpoiler = null;
});
