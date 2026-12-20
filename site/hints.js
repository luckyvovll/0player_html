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
let pendingSpoiler;
const openedSpoilers = new Set();

function spoilerButton(label, description, renderContent) {
  const item = document.createElement("div");
  item.className = "hint-item";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = `${label} · 已遮挡`;
  button.setAttribute("aria-expanded", "false");
  const content = document.createElement("div");
  content.className = "hint-content";
  content.hidden = true;
  item.append(button, content);

  function hide() {
    content.replaceChildren();
    content.hidden = true;
    item.classList.remove("is-open");
    button.textContent = `${label} · 已遮挡`;
    button.setAttribute("aria-expanded", "false");
    openedSpoilers.delete(hide);
  }

  button.addEventListener("click", () => {
    if (!content.hidden) {
      hide();
      return;
    }
    pendingSpoiler = () => {
      renderContent(content);
      content.hidden = false;
      item.classList.add("is-open");
      button.textContent = `收起${label}`;
      button.setAttribute("aria-expanded", "true");
      openedSpoilers.add(hide);
    };
    spoilerDescription.textContent = description;
    spoilerDialog.returnValue = "cancel";
    spoilerDialog.showModal();
  });
  return item;
}

function imageSpoiler(label, description, filename) {
  return spoilerButton(label, description, (content) => {
    const fullImage = document.createElement("a");
    const image = document.createElement("img");
    image.alt = description;
    image.src = `hint-media/${filename}.png`;
    fullImage.href = image.src;
    fullImage.target = "_blank";
    fullImage.rel = "noopener";
    fullImage.setAttribute("aria-label", `${description} · 打开原图`);
    fullImage.append(image);
    content.append(fullImage);
  });
}

for (const region of officialHints) {
  const section = document.createElement("details");
  section.className = "hint-region";
  const summary = document.createElement("summary");
  const english = document.createElement("small");
  english.lang = "en";
  english.textContent = region.en;
  summary.append(region.zh, english);
  section.append(summary);
  for (const [index, [id, frames, zh, en]] of region.groups.entries()) {
    const group = document.createElement("section");
    group.className = "hint-group";
    const heading = document.createElement("h3");
    heading.textContent = `提示 ${index + 1}`;
    const items = document.createElement("div");
    items.className = "hint-items";
    const description = `${region.zh} · ${heading.textContent}`;
    for (let frame = 1; frame <= frames; frame++) {
      const label = `图 ${frame}`;
      items.append(imageSpoiler(label, `${description} · ${label}`, `${id}_${frame}`));
    }
    items.append(spoilerButton("文字说明", `${description} · 中英对照`, (content) => {
      const chineseText = document.createElement("p");
      chineseText.lang = "zh-CN";
      chineseText.textContent = zh;
      const englishText = document.createElement("p");
      englishText.lang = "en";
      englishText.textContent = en;
      content.append(chineseText, englishText);
    }));
    group.append(heading, items);
    section.append(group);
  }
  hintRegions.append(section);
}

hintRegions.append(imageSpoiler("标注地图", "开发者标注了谜题名称的完整地图", "labels"));
document.getElementById("show-hints").addEventListener("click", () => hintsDialog.showModal());
hintsDialog.addEventListener("close", () => {
  for (const hide of openedSpoilers) hide();
});
spoilerDialog.addEventListener("close", () => {
  if (spoilerDialog.returnValue === "reveal") pendingSpoiler?.();
  pendingSpoiler = undefined;
});
