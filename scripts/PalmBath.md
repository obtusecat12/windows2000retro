# Palm Bath 雨天场景

网页里的「视图」菜单提供浴室全景、铜盆洗手台、台面特写、百叶窗、浴缸、浴毯与花盆、花束与折巾、矮凳与手巾、窗台收音机、小黄鸭、洗手液、浴缸托盘、石台与水痕、镜角贴花和托盘提手。点击水龙头切换水流，盆底的塞子保持关闭，停水后水面还在。点击百叶窗切换开合。窗扇各有一套弹簧、阻尼、限位和碰撞回弹，玻璃固定在内框。叶片接触用近似距离计算。

网页使用 Three.js 实时渲染，支持阴影贴图、平面镜、金属环境反射、玻璃透射、局部接触暗部和动态雨雾。网页的实时光线反弹计数 bounces 为 0。八块静态表面的间接漫反射由 Cycles 离线烘焙，保存在 public/palm/bounce.png。切换窗扇和灯光时按状态调节这张图的贡献。动态水面使用实时透射、环境反射和按落水位置计算的波纹。

## 生成可编辑的 Blender 工程

已用 Blender 5.3.1 和 Chromium 验证。以下命令在仓库根目录的 Bash 中运行。Playwright 只用于导出。已有浏览器时可以通过 CHROME_PATH 指定 Chromium 路径。

```sh
npm install --legacy-peer-deps --no-save --package-lock=false playwright
npx playwright install chromium
mkdir -p /tmp/palm
node scripts/palm_snapshot.mjs /tmp/palm/bath.json
PALM_UV=/tmp/palm/paint PALM_PACK=1 blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/studio room 1200 16
```

输出前缀后依次为机位、宽度和每次渲染的采样数。工程内嵌贴图。时间轴第 1 至 15 帧依次切换到 room 全景、window 窗户、vanity 洗手台、tray 花束和折巾、radio 收音机、textiles 矮凳、tub 浴缸、care 洗漱用品、duck 小黄鸭、pump 洗手液、bridge 浴缸托盘、floor 浴毯、residue 石面水痕、mirror_edge 镜角和 handle 托盘提手，机顶闪光灯跟随机位变换。按 F12 可渲染当前机位。十五帧代表取景预设，交互和动态水流在网页端运行。

```sh
PALM_FRAMES=10 blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/window window 1024 4
blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/basin vanity 1152 20
blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/rug floor 1000 16
```

窗边采用固定场景、十个独立随机种子，每次每像素采样 4 次。合成器在场景线性空间等权平均十张半精度 EXR，降噪后混回 12% 原始均值，保留小水滴的边缘。最后统一加高光晕染、镜头色差、边角失光和传感器噪声。重做构图时请使用单次渲染工程，十次合成使用的是固定的 EXR 输入。

Cycles 的光路总上限为 12，漫反射、光泽、透射、体积路径各自上限为 6、8、10、2。ORM 贴图的红通道调节环境遮蔽，另启用 AO 渲染通道。雾局限于窗外体积。远处瀑布用背景图，前景使用分层叶片、带水膜的玻璃和水珠网格。为控制噪点，薄玻璃和水珠不遮挡直射阴影，百叶窗仍真实投影。相机曲线和噪声是早期数码相机的风格模拟。

## 材质与验证

public/palm 下的 patina、tuft、kiln、strand 和 terry 分别用于风化木、浴毯、釉陶、海岸墙纸和毛圈布。每组包含独立固有色、切线空间法线及粗糙度。修改颜色图后可使用 ImageMagick 重新生成同坐标的法线和粗糙度。

```sh
node scripts/palm_maps.mjs patina tuft kiln strand terry duck stool bowl cedar salt lagoon oil
node --import tsx scripts/palm_hinges.test.ts
node --import tsx scripts/palm_surfaces.test.ts
npm run lint
npm run build
```

## 重新烘焙网页光照

在生成 bath.json 后运行以下命令。实际量测的第二套 UV 把地面、三面墙和石台顶面映射到同一个图集。运行时只会读取该图，游戏中无需安装 Blender。若只改变相机位置，烘焙结果仍然有效。移动固定家具后需要重新导出和烘焙。

```sh
PALM_BAKE=1 blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/indirect room 1024 12
node scripts/palm_indirect.mjs /tmp/palm/indirect.png
```

烘焙会暂时隐藏相机闪光灯，排除直接光和材质底色。ImageMagick 在线性空间过滤采样噪点。窗扇打开时的雨天场景是烘焙基准，动态窗影单独计算。收音机刻度与格栅用 node scripts/palm_radio.mjs 重新生成。

## Palm Water 可选扩展

在 Blender 首选项的扩展菜单中从磁盘安装 Palm-Water.zip。打开工程，在 3D 视图按 N，进入 Palm Bath。在渲染预览中调整两处水面的透射、粗糙度、折射率、色调、微波纹和蒸汽。面板直接写入原生着色节点，保存工程即可保留设置。扩展只匹配本工程的材质命名，不需要联网。水面是有折射和吸收的静态快照，水波动画及开关交互由网页代码负责。

```sh
blender -b --command extension build --source-dir scripts/palm_water --output-filepath /tmp/palm/Palm-Water.zip
```

## 重绘 UV

导出工程时设置 PALM_UV 即可在指定目录生成 SVG。已有对应工程时也可以用下面的命令单独生成。

```sh
PALM_UV=/tmp/palm/paint blender -b /tmp/palm/studio.blend --python-exit-code 1 -P scripts/palm_uv.py --python-expr "import bpy; bpy.ops.wm.save_as_mainfile(filepath='/tmp/palm/paint.blend',compress=True)"
```

每个组对应一张 2048 × 2048 的透明线框。Duck 是软胶鸭，Wash 是洗手液，Stool 是柚木矮凳和锤纹盆，Caddy 是竹制浴缸托盘及用品。SVG 图层名和 Blender 物体名一致。相同网格的实例共享图块。展开时临时焊接重复顶点，不改变原网格、法线或渲染用的第一套 UV。

在 Blender 中选择对应物体，在网格数据的 UV 贴图列表里查看 Paint。用新绘制的整组图集替换材质时，添加 UV Map 节点，选择 Paint，连接到新图像纹理的 Vector。重绘单个部件时，先让它使用独立材质，避免修改其他共用材质的物体。原有重复纹理和两张纸标均使用第一套 UV。单改瓶标时直接使用 Isla-Verde-label 或 Kukui-label，替换 lagoon 或 oil 文件，保留原坐标。

duck、stool、bowl、cedar 和 salt 对应软胶、柚木、黄铜、竹板和浴盐。lagoon 和 oil 是虚构品牌的原创标签。每组以同一张颜色图为基础计算法线、粗糙度，图中细微明暗是近似的起伏来源。铜盆本体和龙头来自未修改的 vanity.glb。

## 使用痕迹和局部贴花

在“视图”菜单或 Blender 的第 13 至 15 帧可以查看石面、镜角和托盘提手。第 5 帧可以检查收音机的移印、旋钮倒角和窗台水圈。铜盆和龙头仍使用原版网格，石台水圈在独立网格上。

在 src/core/palmWear.ts 中按物体局部坐标放置痕迹，长度单位为米。每次 stamp 依次传入遮罩名称、颜色、中心、宽度、高度、旋转弧度和是否竖直。修改 marks 的第三个参数调整整组强度。每组相同材质的面在加载时合并，保留独立顶点颜色。导出时同步 alpha 和法线，遮罩只改变接触面，不投出矩形阴影。玻璃上贴纸和收音机丝印单独使用透明边缘。水珠为固定曲面，没有滚动模拟。

tide 是矿物水圈，cuts 是凹陷划痕，spray 是干涸水滴，silt 是缝隙灰尘。每种分别使用带 alpha 的白色底图、切线空间法线和线性粗糙度。需要替换图案时，可用下列命令把一张正方形灰度图集转换为这十二张 WebP，四块按上述顺序从左到右、从上到下排列。原始图集随贴图包提供。

```sh
node scripts/palm_wear.mjs /path/to/Wear-Samples.png
node scripts/palm_radio.mjs
```

重绘托盘与瓶标时使用本次随附的 UV 图，提手绕线、垫圈及掀起的纸标边角改变了这些网格的展开。
