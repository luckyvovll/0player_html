# 0.5players 手机版

这是 [0.5players](https://github.com/al13n321/0.5players) v1.0.3 的浏览器移植版。游戏在支持 WebGL 2 的手机和电脑浏览器内运行。

游玩链接[(https://github.com/luckyvovll/0player_html)].

轻点或拖动棋块，也可用屏幕方向键逐格移动。拖动空白处可平移，双指可平移和缩放。顶部的「起点」只会把视野移回开局位置。

棋盘、视野和最近的撤销重做记录自动保存到当前浏览器的 IndexedDB。同一浏览器打开同一个站点即可继续。在「玩法」菜单可以导出、导入存档，或重新开始。

## 本地预览

在 `web` 目录运行以下命令，然后打开 [本地预览](http://127.0.0.1:8765/)。

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

## 构建

安装并激活 Emscripten SDK 4.0.23，准备 raylib 5.5 源码，再从 `web` 目录执行以下命令。

```sh
python build.py --raylib path/to/raylib
```

构建输出在 `dist`。发布到 GitHub Pages 时，把 `dist` 的内容作为站点根目录发布，其中的 `index.html` 是入口。游戏逻辑和关卡资源都由浏览器加载。

原作 [0PLAYER](https://plus.cerisetalis.com/0PLAYER/) 采用 CC BY 4.0。Michael Kolupaev 的 0.5players 采用 MIT 许可证。发布文件中附带相应署名以及 0.5players 和 raylib 的许可证。
