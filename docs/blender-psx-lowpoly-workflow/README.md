# AI 高模 GLB → 复古 PS1/PS2 低模与透明旋转 GIF 完整工作流

> **适用场景**：将 AI 生成的超高面数 GLB 模型（如 4.8 万面鸡尾酒、食物、道具等），稳定转换为 **~1,000–1,100 三角面、保留关键小细节（如樱桃与细梗）、无光照（Unlit）、零贴图错位** 的 PS1/PS2 复古低模 GLB 与高清透明背景 360° 旋转 GIF。
>
> **核心环境**：`Blender 5.2.5 LTS` + 官方扩展 `PSX Retro Tools v1.8.0` + Python `Pillow`

---

## 一、最终成品效果一览（以鸡尾酒模型为例）

### 1. 原高模 vs 高清不像素版 vs 高清像素模拟版（三图对比）

![原高模 vs 1100面高清不像素版 vs PS1像素模拟版](./assets/cocktail_hd_comparison.png)

### 2. 两版透明背景 360° 循环旋转 GIF（30 帧 · 70ms · 无光照）

| 不像素模拟高清版（`640×640` · `Linear`） | 像素模拟 PS1 高清版（`216×216` → `3×` = `648×648` · `Closest`） |
| :---: | :---: |
| ![Smooth HD Transparent GIF](./assets/cocktail_hd_smooth.gif) | ![Pixelated PS1 HD Transparent GIF](./assets/cocktail_hd_pixelated.gif) |

### 3. 交付资产清单

| 文件 | 说明 |
| :--- | :--- |
| [`assets/cocktail_lowpoly_psx.glb`](./assets/cocktail_lowpoly_psx.glb) | 校验通过的干净低模 GLB（`1,087` 三角面、内嵌 `512×512` 复古低保真贴图、无光照材质，可直接用于 Three.js / Web） |
| [`assets/cocktail_lofi_512.png`](./assets/cocktail_lofi_512.png) | `512×512` 128 色 Floyd-Steinberg + 轻度 JPEG 复古低保真贴图 |
| [`assets/cocktail_hd_smooth.gif`](./assets/cocktail_hd_smooth.gif) | `640×640` 透明底不像素版 360° 旋转 GIF（30 帧） |
| [`assets/cocktail_hd_pixelated.gif`](./assets/cocktail_hd_pixelated.gif) | `648×648` 透明底 PS1 像素模拟版 360° 旋转 GIF（30 帧） |
| [`scripts/build_cocktail_hd_gifs.py`](./scripts/build_cocktail_hd_gifs.py) | 全自动无头（Headless）Blender 5.2+ 重拓扑、分区降面、烘焙、GLB 导出与序列帧渲染脚本 |
| [`scripts/pack_cocktail_hd_gifs.py`](./scripts/pack_cocktail_hd_gifs.py) | 透明背景 GIF 合成与三图对比板生成脚本 |

---

## 二、全流程架构图

```mermaid
flowchart TD
    A["AI 生成高模 GLB<br/>(48,270 tris · UV 缝拆点 · 2048px 贴图)"] --> B["1. 归一化 & 纯无光照化<br/>居中接地 Z=0 · Emission Strength=1.0"]
    B --> C["2. Voxel Remesh 重拓扑<br/>voxel_size = 0.0045<br/>缝合碎面，保住细樱桃梗"]
    C --> D["3. 分区两段式精确降面<br/>Pass A: 杯身 z < 0.77 -> ~450 tris<br/>Pass B: 顶部装饰 z >= 0.77 -> ~650 tris"]
    D --> E["4. PSX Triangulate + Shade Flat<br/>总计 ~1,100 三角面硬棱低模"]
    E --> F["5. Smart UV + 零循环依赖高到低烘焙<br/>Cycles EMIT · 1024px · cage=0.012 · margin=16"]
    F --> G["6. 高清复古低保真贴图<br/>512x512 · 128色 Floyd-Steinberg · JPEG q=72"]
    G --> H["7. 校验并导出干净低模 GLB<br/>(未叠加运行时 GTE 抖动)"]
    G --> I["8. 挂载 PSX GTE Screen Snap (320x320)<br/>跳过 Texture Distort 防止 UV 越界"]
    I --> J1["9A. 不像素高清透明序列<br/>640x640 · Linear · Blackman-Harris"]
    I --> J2["9B. PS1 像素模拟透明序列<br/>216x216 · Closest · Box 0.01 -> 3x 放大"]
    J1 --> K["10. 透明 GIF 打包<br/>Alpha>=128 硬切 · disposal=2 · 30帧/70ms"]
    J2 --> K
```

---

## 三、分步操作 SOP 与核心参数

### 第 0 步：环境与插件安装

1. 安装 **Blender 5.2+ LTS**（`PSX Retro Tools v1.8.0` 要求 Blender 5.0+）。
2. 命令行安装并启用扩展（`PSX Retro Tools` 内部已附带 `Pillow`）：
   ```bash
   blender --command extension install-file -r user_default -e psx-retro-tools-linux-x64.zip
   ```
3. **脚本注意**：若在无头脚本中调用了 `bpy.ops.wm.read_factory_settings(use_empty=True)`，必须紧接着重新启用扩展：
   ```python
   bpy.ops.preferences.addon_enable(module="bl_ext.user_default.psx_retro_tools")
   ```

---

### 第 1 步：模型归一化与纯无光照（Unlit）材质

AI 生成的贴图通常已经自带烘焙好的明暗与色彩，额外打光会导致材质发灰或产生不自然的硬阴影：
- 删除或关闭场景中所有灯光，将 `World -> Background Strength` 设为 `0.0`。
- `Color Management -> View Transform` 设为 **`Standard`**（不要用 `AgX` / `Filmic`，防止高饱和水果颜色发灰）。
- 原高模材质：`Principled BSDF` 断开 `Metallic / Roughness / Normal`，`Roughness = 1.0`，`Specular IOR Level = 0.0`，将原贴图直接连到 **`Emission Color`** 且 **`Emission Strength = 1.0`**。

---

### 第 2 步：体素重拓扑（Voxel Remesh）解决 AI 高模破碎问题

**为什么不能直接对 AI 高模 `Decimate`？**  
AI 生成的 GLB 往往按 UV 接缝拆分顶点（例如 `48,270` 面对应 `41,175` 个分裂顶点），且内部存在非流形碎面。直接降面会撕裂出破洞、或把细长收腰压塌。

- 复制一份高模作为低模基底 `Model_Low`，清空材质。
- 添加 `REMESH` 修改器：
  - `mode = 'VOXEL'`
  - **`voxel_size = 0.0045`**（关键经验值：`0.006` 会让极细的樱桃梗断裂或变淡，`0.0045` 能完整保住樱桃梗、花瓣、吸管并形成 100% 封闭流形）
  - `adaptivity = 0.0`

---

### 第 3 步：分区两段式精确预算降面（保住顶部樱桃与细节）

均匀降面会把大量三角面浪费在面积较大的杯身上，导致体积很小的樱桃、樱桃梗、小花只分到几个三角面而糊成一团。

使用 **顶点组（Vertex Group）+ 两段式 `COLLAPSE` Decimate** 精准分配面数预算：

1. 按高度（本项目 `z = 0.77`）划分两个顶点组：
   - `Body_Only`（`z < 0.77`）：杯身与杯脚 → 降到约 **`450` 三角面**，保留明显的低模硬棱块面感。
   - `Detail_Only`（`z >= 0.77`）：樱桃、红梗、小花、橙片、双吸管 → 分配约 **`650` 三角面**，确保小装饰轮廓清晰。
2. 依次应用两段 `Decimate` 后，执行 `bpy.ops.object.psx_triangulate()` 并全选设为 **`Shade Flat`**。
3. 结果：`48,270` 面 → 精准 **`~1,100` 三角面 / `544` 顶点**（降面率 **97.7%**）。

---

### 第 4 步：Smart UV 展开 + 零循环依赖高到低烘焙

1. 对低模执行 `Smart UV Project`：
   - `angle_limit = 66°`
   - `island_margin = 0.025`（给外扩留足安全间隔，避免不同岛之间串色）
2. **零循环依赖烘焙要点（极重要）**：
   - 新建一张 `1024×1024`（`sRGB`）空白图 `CleanBake_1024`。
   - 在低模材质节点树中创建一个 `Image Texture` 节点指向该图，将其设为 `active`，**但先不要连接到 `Principled BSDF` 的任何输入口！**（连了会触发循环依赖导致烘焙错乱或黑斑）
3. 选中 `Model_High` → 加选激活 `Model_Low`，执行 **Cycles `EMIT` 烘焙**：
   - `use_selected_to_active = True`
   - **`cage_extrusion = 0.012`**（不要太大，如 `0.04` 会射穿相邻的吸管/橙片导致贴图错位串色）
   - `max_ray_distance = 0.045`
   - **`margin = 16`**（向外扩边 16px，彻底消除低模 UV 接缝黑线）
   - `samples = 10`

---

### 第 5 步：高清复古低保真贴图后处理

将 `1024×1024` 干净烘焙图用 `Pillow` 转为清晰但保留年代感的复古低保真贴图：
- 缩放到 **`512×512`**（`LANCZOS`），饱和度微调 `1.03`。
- **`128` 色中位切分量化 + Floyd-Steinberg 抖动**（比 16 色 Bayer 抖动干净得多，既保留 PS2/早期 3D 时代颗粒感，又不会让橙子发灰发脏）。
- 经过一次 **`JPEG quality=72`** 轻度压缩再存为 PNG，赋予真实的 2000 年代低保真贴图柔和质感。
- 贴回低模材质的 `Base Color` 与 `Emission Color`（`Emission Strength = 1.0`，`extension = 'EXTEND'`）。

---

### 第 6 步：导出干净低模 GLB 与施加 PSX 复古特效

1. **先导出静态低模 GLB**（在加运行时相机抖动前导出）：
   - 调用 `low_obj.data.validate()` 校验网格。
   - `export_scene.gltf(..., export_format='GLB', use_selection=True, export_apply=False)`。
2. **再叠加 `PSX Retro Tools` 运行时特效**：
   - 开启 **`GTE Screen Snap`**（`CUSTOM 320×320`，`ROUND`），在旋转时产生微妙的 PS1 顶点网格吸附抖动感。
   - **刻意关闭 `Texture Distort`（仿射扭曲）**：`Smart UV Project` 的碎片岛较多，着色器级 UV 扭曲会把采样点推入黑色 UV 间隙造成黑边与色块错位。

---

### 第 7 步：两版透明背景渲染与 GIF 打包

场景统一设置：`Cycles CPU`、`Film Transparent = True`、`PNG RGBA 8-bit`、`samples = 4`、`30` 帧旋转 360°。

| 版本 | 渲染分辨率 | 贴图插值 | 抗锯齿滤波器 | 后处理 |
| :--- | :--- | :--- | :--- | :--- |
| **不像素高清版** | `640×640` | `Linear` | `Blackman-Harris (1.4)` | 直接打包透明 GIF |
| **PS1 像素模拟版** | `216×216` | `Closest` | **`BOX (width=0.01)`**（零模糊硬像素边缘） | **`3×` 最近邻放大 → `648×648`** 后打包 |

**透明 GIF 打包避坑设置**（`pack_cocktail_hd_gifs.py`）：
- 将 Alpha `< 128` 的像素硬切为透明索引 `255`（避免半透明抗锯齿边缘在 GIF 中变成一圈黑灰毛边）。
- 保存参数必须包含 `transparency=255` 与 **`disposal=2`**（每帧清屏再画下一帧，防止透明旋转出现残影拖尾）。
- 帧间隔 `duration=70ms`（约 14.3 FPS，30 帧约 2.1 秒一圈，丝滑且带复古节拍）。

---

## 四、踩坑与避坑速查表

| 遇到的问题 | 根本原因 | 正确解法 |
| :--- | :--- | :--- |
| 直接降面后模型破洞、断裂 | AI 高模按 UV 缝拆点且存在非流形碎面 | 先 `Voxel Remesh` 缝合成封闭体，再降面并重新高到低烘焙 |
| 降到 ~1000 面后樱桃/细梗糊掉 | 均匀 `Decimate` 把面数全给了杯身 | `voxel_size=0.0045` + 顶点组两段式降面（杯身 450 + 装饰 650） |
| 贴图出现错位、串色、黑斑 | 1) 烘焙目标连在材质上造成循环依赖；2) `cage_extrusion` 过大射穿相邻部件；3) `Texture Distort` 把 UV 推入 Smart UV 黑缝 | 1) 烘焙时断开目标贴图连线；2) 收紧 `cage_extrusion=0.012`、`margin=16`；3) Smart UV 资产禁用 `Texture Distort` |
| 单次 `Decimate` 反转顶点组降不动 | 顶点权重 `1.0` + `invert_vertex_group=True` 会完全锁死该区域零折叠 | 拆成两个独立顶点组分两步 `Decimate` 精确控面 |
| PSX 内置 16 色 Bayer 抖动发脏 | 16 色对多色水果过度量化 | 改用 `512×512` 128 色 Floyd-Steinberg + JPEG `q=72` |
| 透明 GIF 旋转拖影或黑边 | 缺少 `disposal=2` 或未对半透明边缘硬二值化 | `alpha < 128` 映射到索引 `255`，保存带 `disposal=2` |

---

## 五、一键复现命令

```bash
# 1. 运行 Blender 5.2+ 无头重拓扑、烘焙、导出低模 GLB 与渲染序列帧
blender --background --python docs/blender-psx-lowpoly-workflow/scripts/build_cocktail_hd_gifs.py -- \
  --input path/to/your_ai_highpoly.glb \
  --out-dir ./psx_cocktail_out \
  --voxel-size 0.0045 \
  --z-split 0.77 \
  --body-tris 450 \
  --total-tris 1100 \
  --bake-res 1024 \
  --lofi-res 512 \
  --lofi-colors 128 \
  --gte-res 320 \
  --frames 30

# 2. 合成两版透明背景 360° 旋转 GIF 与三图对比预览
python3 docs/blender-psx-lowpoly-workflow/scripts/pack_cocktail_hd_gifs.py \
  --work-dir ./psx_cocktail_out \
  --frames 30 \
  --pixel-upscale 3 \
  --duration-ms 70
```

> **提示**：换用其他 AI 模型时，通常只需调整 `--z-split`（如果不需要分区保护，可把 `--z-split` 设到模型高度以上并把 `--body-tris` 设为目标面数）以及 `--voxel-size`（模型有极细部件时用 `0.004–0.005`，一般道具用 `0.006–0.01`）。
