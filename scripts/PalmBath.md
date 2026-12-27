# Palm Bath 雨天场景

网页里的「视图」菜单提供浴室全景、铜盆洗手台、台面特写、百叶窗、浴缸、浴毯与花盆。点击水龙头切换水流，盆底的塞子保持关闭，停水后水面还在。点击百叶窗切换开合。窗扇各有一套弹簧、阻尼、限位和碰撞回弹，玻璃固定在内框。叶片接触用近似距离计算。

网页使用 Three.js 实时渲染，支持阴影贴图、平面镜、金属环境反射、玻璃透射、局部接触暗部和动态雨雾。诊断面板的 bounces 为 0。多次间接反弹在单独的 Blender 工程中计算。

## 生成可编辑的 Blender 工程

已用 Blender 5.3.1 和 Chromium 验证。以下命令在仓库根目录的 Bash 中运行。Playwright 只用于导出。已有浏览器时可以通过 CHROME_PATH 指定 Chromium 路径。

```sh
npm install --legacy-peer-deps --no-save --package-lock=false playwright
npx playwright install chromium
mkdir -p /tmp/palm
node scripts/palm_snapshot.mjs /tmp/palm/bath.json
PALM_PACK=1 blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/studio room 1200 16
```

输出前缀后依次为机位、宽度和每次渲染的采样数。工程内嵌贴图。时间轴第 1 至 4 帧分别切换到 room 全景、window 窗户、vanity 洗手台和 floor 浴毯，机顶闪光灯跟随机位变换。按 F12 可渲染当前机位。四帧代表取景预设，交互和动态水流在网页端运行。

```sh
PALM_FRAMES=10 blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/window window 1024 4
blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/basin vanity 1152 20
blender -b --python-exit-code 1 -P scripts/palm_cycles.py -- /tmp/palm/bath.json /tmp/palm/rug floor 1000 16
```

窗边采用固定场景、十个独立随机种子，每次每像素采样 4 次。合成器在场景线性空间等权平均十张半精度 EXR，降噪后混回 12% 原始均值，保留小水滴的边缘。最后统一加高光晕染、镜头色差、边角失光和传感器噪声。重做构图时请使用单次渲染工程，十次合成使用的是固定的 EXR 输入。

Cycles 的光路总上限为 12，漫反射、光泽、透射、体积路径各自上限为 6、8、10、2。ORM 贴图的红通道调节环境遮蔽，另启用 AO 渲染通道。雾局限于窗外体积。远处瀑布用背景图，前景使用分层叶片、带水膜的玻璃和水珠网格。为控制噪点，薄玻璃和水珠不遮挡直射阴影，百叶窗仍真实投影。相机曲线和噪声是早期数码相机的风格模拟。

## 材质与验证

public/palm 下的 patina、tuft、kiln 分别用于风化木、浴毯和釉陶。每组包含独立固有色、切线空间法线及粗糙度。修改颜色图后可使用 ImageMagick 重新生成同坐标的法线和粗糙度。

```sh
node scripts/palm_maps.mjs patina tuft kiln
node --import tsx scripts/palm_hinges.test.ts
node --import tsx scripts/palm_surfaces.test.ts
npm run lint
npm run build
```
