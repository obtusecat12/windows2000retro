# Low Tide Tiki Club

74 件 PS2 风格的 Tiki 酒吧模型。家具使用 R3 修订版，饮品、餐食和小道具使用 R2。所有单件 GLB 都已嵌入贴图，可单独导入。

![R3 弧形卡座](Previews/R3/Tiki-R3-Arc.jpg)

| 分组 | 数量 | 版本 | 预览 | 文件 |
| --- | ---: | --- | --- | --- |
| 鸡尾酒 | 22 | R2 | [查看](01-Cocktails/Preview.jpg) | [GLB](01-Cocktails/GLB) · [Blender](01-Cocktails/Blender) |
| 餐食 | 12 | R2 | [查看](02-Food/Preview.jpg) | [GLB](02-Food/GLB) · [Blender](02-Food/Blender) |
| 小道具 | 20 | R2 | [查看](03-Small-Props/Preview.jpg) | [GLB](03-Small-Props/GLB) · [Blender](03-Small-Props/Blender) |
| 家具 | 20 | R3 | [正面](04-Furniture/Preview.jpg) · [背面](04-Furniture/Rear.jpg) | [GLB](04-Furniture/GLB) · [Blender](04-Furniture/Blender) |

## 导入和编辑

**打开 Blender 工程**　鸡尾酒和 R3 家具工程可直接打开。餐食、小道具和三个展示场景共 5 个工程按原始字节分卷，文件名以 `.blend.001` 等结尾。下载完整目录并解压，进入 `Low-Tide-Tiki` 后运行以下命令之一。脚本只用 Python 3.8+ 标准库，校验 SHA-256 后在各自的 Blender 目录生成原始工程，保留分卷和已有文件。

- Windows 用 `py restore_blend.py`
- macOS 或 Linux 用 `python3 restore_blend.py`
- 如已安装 7-Zip，也可分别解压每个工程的 `.001` 文件。请将同一工程的分卷放在一起。

使用单件 GLB 时无需还原工程。

每个分组都包含独立的 GLB、可编辑的 Blender 工程和 Textures 目录。导入时请保留顶点色、UV、自定义法线和线性贴图过滤。分组工程中的父级空物体用于陈列，清除父级位置可恢复原始坐标。

[模型索引](Asset-Index.csv) 列出每件模型的版本、三角面数、内嵌贴图数量、相对路径和 SHA-256 校验值。

## 展示与修订

[三个展示场景](05-Showcase) 保留原有布景与渲染，未同步替换为新版家具。查看 [R3 卡座对比](Previews/R3/Tiki-R3-Booths.jpg) 可看到弧形卡座的完整扶手和重新衔接的转角靠背。Previews/R2 中保留较早的对比图。
