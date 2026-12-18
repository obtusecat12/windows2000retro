# Low Tide Tiki Club · 108 件插画菜单版

![泻湖餐厅](Low-Tide-Itch/Scenes/01-Window-Light.png)

## 打开 Blender 工程

下载并解压仓库后，在本目录执行一次 `python3 restore_blend.py`。Windows 可用 `py restore_blend.py`。脚本只用 Python 3 标准库，在本地读取 `Blender-Parts`，还原主工程、厨房与餐具分组和 7 个场景工程。它会逐个核对 SHA-256，并保留已有的不同版本。

108 个 GLB、其余 5 个分组工程和所有展示素材均可直接使用。

## 从这里开始

- [模型目录](Low-Tide-Tiki-R4/)中包含 Blender 5.0.1 主工程 `Low-Tide-Tiki-R4/Low-Tide-Tiki-108-R4.blend`、[7 个分组工程](Low-Tide-Tiki-R4/Blender/)、[108 个独立 GLB](Low-Tide-Tiki-R4/GLB/) 和 [尺寸及面数表](Low-Tide-Tiki-R4/Asset-Index.csv)。
- [场景工程](Low-Tide-Scenes/)按 7 个机位分别保存，贴图已内嵌。海面与天空使用针对各机位布置的背景图。
- [itch.io 发布素材](Low-Tide-Itch/)中包含 [630 × 500 封面](Low-Tide-Itch/Low-Tide-Cover.png)、[7 张场景实渲](Low-Tide-Itch/Scenes/)、[15 张旋转 GIF](Low-Tide-Itch/Loops/) 和 [双面菜单](Low-Tide-Itch/Menu/)。
- 下载后可在浏览器中打开 `Low-Tide-Itch/Preview.html` 或 `Low-Tide-Tiki-R4/Index.html` 查看本地图库。

## 资产清单

| 分组 | 数量 |
| --- | ---: |
| 鸡尾酒 | 22 |
| 厨房餐食 | 12 |
| 餐具与酒吧小件 | 20 |
| 餐厅家具 | 20 |
| 藤编座椅 | 10 |
| 自助餐与水果 | 17 |
| 竹制吧台 | 7 |

折页菜单的饮料面和晚餐面采用独立生成的插画，保留原版品名和价格。仓库仅收录新版菜单。模型目录里的 Showcase 保留 R4 原图，新版展示请查看发布素材。

![海边吧台](Low-Tide-Itch/Scenes/02-Bar-Stools.png)

## 旋转展示

[按画面位置查看 51 件模型的源文件](Low-Tide-Itch/Loops/Index.csv)。每组循环 3.84 秒，48 帧。为方便比较细节，各件的展示比例有调整。

![饮料](Low-Tide-Itch/Loops/03-Drinks-Island-Classics.gif)
![甜点](Low-Tide-Itch/Loops/09-Kitchen-Sweet-Course.gif)

还原工程后，在当前目录执行 `sha256sum -c SHA256SUMS` 可以校验三个目录中全部 303 个文件。
