"""Blender 5.3.1. Run from the project root after palm_snapshot.mjs.
blender -b -P scripts/palm_cycles.py -- /tmp/palm.json /tmp/bath room 960 24
See cams for the fifteen viewpoints. Use PALM_PACK=1 to save a portable .blend.
"""

import base64
import json
import math
import os
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1 :]
source, out, view, width, samples = args[:5]
random.seed(123)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
cy = scene.cycles
scene.view_layers[0].use_pass_ambient_occlusion = True
cy.samples = int(samples)
cy.max_bounces = 12
cy.diffuse_bounces = 6
cy.glossy_bounces = 8
cy.transmission_bounces = 10
cy.transparent_max_bounces = 16
cy.volume_bounces = 2
cy.sample_clamp_indirect = 5
cy.use_adaptive_sampling = False
cy.use_denoising = True
cy.seed = 232
scene.render.resolution_x = int(width)
scene.render.resolution_y = round(int(width) * (1.25 if view == "tray" else 0.75))
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world = bpy.data.worlds.new("Humid sky")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.57, 0.72, 0.95, 1)
bg.inputs[1].default_value = 0.32
root = Path.cwd()
data = json.loads(Path(source).read_text(encoding="utf-8"))
images = {}


def image(name, raw):
    assert Path(name).name == name
    path = root / "public/palm" / name
    if not path.exists():
        path = root / "src/assets/images/palm_bath" / name
    if (name, raw) not in images:
        im = bpy.data.images.load(str(path))
        if raw:
            im.colorspace_settings.name = "Non-Color"
        images[name, raw] = im
    return images[name, raw]


def make(d):
    key = d.get("special", "")
    name = d.get("albedo") or d.get("name") or key or "Fittings"
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nodes = nt.nodes
    bs = nodes.get("Principled BSDF")

    def node(kind, x, y):
        n = nodes.new("ShaderNode" + kind)
        n.location = (x, y)
        return n

    def link(a, b):
        if isinstance(a, bpy.types.NodeSocket):
            nt.links.new(a, b)
        else:
            b.default_value = a

    def feed(k, a):
        link(a, bs.inputs[k])

    def mathnode(op, a, b, x=-510, y=0):
        n = node("Math", x, y)
        n.operation = op
        link(a, n.inputs[0])
        link(b, n.inputs[1])
        return n.outputs[0]

    texCoord = node("TexCoord", -1810, 360)
    uv = texCoord.outputs["UV"]
    if d.get("repeat") and d["repeat"] != [1, 1]:
        n = node("VectorMath", -1570, 280)
        n.operation = "MULTIPLY"
        link(uv, n.inputs[0])
        link((*d["repeat"], 1), n.inputs[1])
        uv = n.outputs[0]
    if d.get("flip") == False:
        n = node("VectorMath", -1370, 290)
        n.operation = "MULTIPLY_ADD"
        link(uv, n.inputs[0])
        link((1, -1, 1), n.inputs[1])
        link((0, 1, 0), n.inputs[2])
        uv = n.outputs[0]

    def tex(file, y, raw=True):
        n = node("TexImage", -975, y)
        n.image = image(file, raw)
        n.extension = "MIRROR" if d.get("mirror") else "REPEAT"
        link(uv, n.inputs[0])
        return n

    color = (*(d.get("color") or [0.7] * 3), 1)
    if d.get("albedo"):
        a = tex(d["albedo"], 550, False)
        mul = node("MixRGB", -565, 550)
        mul.blend_type = "MULTIPLY"
        link(1, mul.inputs[0])
        link(color, mul.inputs[1])
        link(a.outputs[0], mul.inputs[2])
        color = mul.outputs[0]
        if d.get("alpha") or key in ["dirt", "transfer"]:
            feed("Alpha", mathnode("MULTIPLY", a.outputs[1], 0.55 if key == "dirt" else d.get("coverage", 1)))
    if key == "garden":
        n = node("Emission", -60, 320)
        link(color, n.inputs[0])
        link(2.85, n.inputs[1])
        link(n.outputs[0], nodes.get("Material Output").inputs[0])
        return m
    if key == "mirror":
        feed("Base Color", (0.88, 0.9, 0.87, 1))
        feed("Metallic", 1)
        feed("Roughness", 0.038)
        return m
    if d.get("vertexTint") or d.get("instanceTint"):
        tint = node("VertexColor" if d.get("vertexTint") else "ObjectInfo", -935, 1410)
        if d.get("vertexTint"):
            tint.layer_name = "Wear"
        wear = node("MixRGB", -430, 1270)
        wear.blend_type = "MULTIPLY"
        link(1, wear.inputs[0])
        link(color, wear.inputs[1])
        link(tint.outputs["Color"], wear.inputs[2])
        color = wear.outputs[0]
    if d.get("ao"):
        ao = node("SeparateColor", -690, 980)
        link(tex(d["ao"], 990).outputs[0], ao.inputs[0])
        occlusion = node("MixRGB", -313, 790)
        occlusion.blend_type = "MULTIPLY"
        link(0.67, occlusion.inputs[0])
        link(color, occlusion.inputs[1])
        link(ao.outputs[0], occlusion.inputs[2])
        color = occlusion.outputs[0]
    feed("Base Color", color)
    rough = d.get("roughness", 0.44)
    metal = d.get("metallic", 0)
    if d.get("rough"):
        chan = node("SeparateColor", -661, 129)
        link(tex(d["rough"], 160).outputs[0], chan.inputs[0])
        rough = mathnode("MULTIPLY", chan.outputs[1], rough)
        if d.get("metal"):
            metal = mathnode("MULTIPLY", chan.outputs[2], metal, -470, -185)
    feed("Roughness", rough)
    feed("Metallic", metal)
    if d.get("normal"):
        norm = node("NormalMap", -516, -390)
        link(tex(d["normal"], -340).outputs[0], norm.inputs["Color"])
        link(0.62 * d.get("strength", 1), norm.inputs[0])
        feed("Normal", norm.outputs[0])
    if name in ["kiln.webp", "bath_porcelain_glaze.webp", "stone.webp", "patina.webp"]:
        feed("Coat Weight", 0.32)
        feed("Coat Roughness", 0.18)
    if name in ["terry.webp", "tuft.webp", "bath_linen_towel_albedo.webp"]:
        feed("Sheen Weight", 0.31)
        feed("Sheen Roughness", 0.75)
    e = d.get("emission")
    if e and max(e) > 0.05:
        # Leaf emission follows the source veins, including overcast backlight.
        feed("Emission Color", color if d.get("alpha") and d.get("albedo") else (*e, 1))
        feed("Emission Strength", 3.4 if name == "ivory" else 0.85)
    if name in ["duck.webp", "stool.webp", "cedar.webp", "bowl.webp"]:
        feed("Coat Weight", 0.29)
        feed("Coat Roughness", 0.22)
    if key in ["pool", "stream"]:
        feed("Base Color", (0.68, 0.956, 0.91, 1) if key == "pool" else (0.94, 0.99, 1, 1))
        feed("Metallic", 0)
        feed("Transmission Weight", 0.965 if key == "pool" else 0.98)
        feed("IOR", 1.333)
        feed("Roughness", 0.032)
        wave = node("TexNoise", -900, -520)
        link(uv, wave.inputs[0])
        link(34, wave.inputs["Scale"])
        bump = node("Bump", -431, -500)
        link(wave.outputs[0], bump.inputs["Height"])
        link(0.35, bump.inputs["Strength"])
        link(0.004, bump.inputs["Distance"])
        feed("Normal", bump.outputs[0])
    if key == "bead":
        feed("Transmission Weight", 0.97)
        feed("IOR", 1.333)
        feed("Roughness", 0.047)
        feed("Coat Weight", 0.21)
    if key == "wet":
        feed("Alpha", 0.115)
        feed("Roughness", 0.08)
    if key == "pane":
        a = tex("bath_window_fog.png", 500, False)
        amount = mathnode("MULTIPLY", a.outputs[1], 0.38)
        feed("Base Color", (0.77, 0.86, 0.83, 1))
        feed("Roughness", amount)
        feed("IOR", 1.45)
        feed("Transmission Weight", 0.985)
        feed("Alpha", mathnode("ADD", amount, 0.18, -379, -260))
    return m


materials = {k: make(d) for k, d in data["materials"].items()}


def arr(buf, n, t="<f4"):
    return np.frombuffer(base64.b64decode(buf), dtype=t).reshape(-1, n)


def geo(g):
    pos = arr(g["p"], 3)
    ids = arr(g["idx"], 3, "<u4") if g["idx"] else np.arange(len(pos)).reshape(-1, 3)
    # Static wave profile for the snapshot of the running tap.
    if g.get("impact") and len(pos) != 55 * 47:
        pos = pos.copy()
        x, y = pos[:, 0], pos[:, 1]
        for cx, cy, strength in [
            (-0.702, 0.036, 0.005),
            (-0.562, 0.009, 0.003),
            (-0.22, -0.03, 0.0014),
        ]:
            r = np.hypot(x - cx, y - cy)
            pos[:, 2] += strength * np.sin(133 * r) * np.exp(-5 * r)
        pos[:, 2] += 0.0011 * np.sin(35 * x + 19 * y) * np.cos(y * 44 - 0.23)
    elif g.get("impact"):
        pos = pos.copy()
        radius = np.hypot(pos[:, 0], pos[:, 1] - 0.045)
        pos[:, 2] += 0.0021 * np.sin(radius * 235) * np.exp(-radius * 15) - 0.003 * np.exp(
            -((radius / 0.009) ** 2)
        )
    mesh = bpy.data.meshes.new("Surface")
    mesh.from_pydata(pos.tolist(), [], ids.tolist())
    if g.get("tint"):
        wear = mesh.color_attributes.new(name="Wear", type="FLOAT_COLOR", domain="POINT")
        rgba = np.ones((len(pos), 4), np.float32)
        rgba[:, :3] = arr(g["tint"], 3)
        wear.data.foreach_set("color", rgba.ravel())
    if g["uv"]:
        uv = mesh.uv_layers.new()
        uv.data.foreach_set("uv", arr(g["uv"], 2)[ids].ravel())
    if g["normal"] and not g.get("impact"):
        mesh.polygons.foreach_set("use_smooth", np.ones(len(ids), dtype=bool))
        mesh.normals_split_custom_set_from_vertices(arr(g["normal"], 3).tolist())
    mesh.update()
    return mesh


assets = {}
change = Matrix.Rotation(math.pi / 2, 4, "X")


def add(n, d):
    o = bpy.data.objects.new(n, d)
    scene.collection.objects.link(o)
    return o


receivers = []
for entry in data["objects"]:
    g, m = str(entry["geo"]), str(entry["mat"])
    if (g, m) not in assets:
        raw = data["geometries"][g]
        impact = data["materials"][m].get("special") == "pool"
        obj = geo(dict(raw, impact=impact))
        if impact:
            obj.polygons.foreach_set("use_smooth", np.ones(len(obj.polygons), dtype=bool))
        obj.materials.append(materials[m])
        assets[g, m] = obj
    o = add(entry["name"], assets[g, m])
    if entry["name"] in ["Wash | Blown bottle", "Wash | Aloe gel"]:
        shader = o.active_material.node_tree.nodes.get("Principled BSDF")
        bottle = entry["name"].endswith("bottle")
        shader.inputs["Transmission Weight"].default_value = 0.99 if bottle else 0.56
        shader.inputs["Roughness"].default_value = 0.096 if bottle else 0.16
        shader.inputs["IOR"].default_value = 1.49 if bottle else 1.35
        o.visible_shadow = False
    if entry.get("bake"):
        receivers.append((o, entry))
    if data["materials"][m].get("special") in ["pool", "stream", "bead", "transfer"]:
        o.visible_shadow = False
    if entry.get("instanceTint"):
        o.color = (*entry["instanceTint"], 1)
    o.matrix_world = (
        change @ Matrix([entry["transform"][i : i + 4] for i in range(0, 16, 4)]).transposed()
    )
    if data["materials"][m].get("special") in ["garden", "pane"]:
        o.visible_shadow = False


def xyz(p):
    return Vector((p[0], -p[2], p[1]))


def aim(o, p, to):
    o.location = xyz(p)
    o.rotation_euler = (xyz(to) - o.location).to_track_quat("-Z", "Y").to_euler()


def area(name, p, to, power, color, size, sy=None):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = power
    light.color = color
    light.shape = "RECTANGLE" if sy else "DISK"
    light.size = size
    if sy:
        light.size_y = sy
    o = add(name, light)
    aim(o, p, to)
    if name in ["Sky through louvres", "Sun through trees", "Compact fill flash"]:
        o.visible_transmission = False
        o.visible_glossy = False
        o.visible_camera = False
    return o


area(
    "Sky through louvres", (-0.37, 2.03, -2.65), (0.73, 0.47, 0.23), 210, (0.8, 0.91, 1), 2.04, 1.47
)
area("Sun through trees", (-1.17, 3.48, -4.4), (0.85, 0.36, 0.11), 450, (1, 0.89, 0.64), 0.52)
for x in [-0.73, 0.49]:
    area("Scallop bulb", (2.035, 1.57, x), (1.86, 0.85, x), 8, (1, 0.69, 0.38), 0.124)
area("Candle", (0.19, 0.85, -0.61), (0.17, 0.5, -0.6), 0.33, (1, 0.37, 0.065), 0.035)
cams = {
    "room": ((-0.33, 1.56, 3.27), (0.16, 1.01, -1.36), 45, 51),
    "window": ((-0.06, 1.666, 0.73), (0.11, 1.716, -2), 43, 14),
    "vanity": ((0.265, 1.53, 0.71), (1.91, 1.15, -0.09), 50, 8),
    "tray": ((1.02, 1.41, -0.074), (1.948, 1.221, -0.54), 56, 3.1),
    "radio": ((0.67, 1.124, -1.24), (0.87, 0.987, -1.755), 33, 1.1),
    "textiles": ((-0.85, 0.84, 1.17), (-1.09, 0.256, 0.327), 37, 4.2),
    "tub": ((-0.12, 1.24, 0.64), (-0.21, 0.636, -0.66), 37, 3.2),
    "care": ((0.985, 1.276, 0.727), (1.846, 1.005, 0.379), 32, 2.1),
    "duck": ((-0.152, 0.782, -0.098), (-0.355, 0.631, -0.63), 29, 0.48),
    "pump": ((1.518, 1.095, 0.476), (2.0, 0.954, 0.325), 31, 0.55),
    "bridge": ((-0.119, 1.112, 0.271), (0.208, 0.77, -0.63), 35, 2.95),
    "floor": ((-0.39, 1.36, 1.68), (-0.655, 0.25, -0.11), 47, 17),
    "residue": ((1.69, 1.106, 0.425), (1.947, 0.874, 0.291), 35, 0.335),
    "mirror_edge": ((1.223, 1.39, 0.412), (2.112, 1.319, 0.077), 32, 3.2),
    "handle": ((0.002, 0.924, -0.035), (0.203, 0.725, -0.279), 30, 0.40),
}


def camera(name):
    p, to, fov, _ = cams[name]
    cam = bpy.data.cameras.new(name)
    cam.sensor_fit = "VERTICAL"
    cam.sensor_height = 24
    cam.lens = 12 / math.tan(math.radians(fov * 0.5))
    cam.dof.use_dof = True
    cam.dof.focus_distance = (xyz(p) - xyz(to)).length
    cam.dof.aperture_fstop = 8
    c = add(name, cam)
    aim(c, p, to)
    return c


cameras = {n: camera(n) for n in cams}
scene.camera = cameras[view]
p, to, _, power = cams[view]
flash = area(
    "Compact fill flash", (p[0] - 0.05, p[1] + 0.075, p[2]), to, power, (1, 0.971, 0.93), 0.056
)
# Each frame is a separate view with its own on-axis flash.
scene.frame_end = len(cams)
for frame_no, (name, (origin, target, _, power)) in enumerate(cams.items(), start=1):
    marker = scene.timeline_markers.new(name, frame=frame_no)
    marker.camera = cameras[name]
    aim(flash, (origin[0] - 0.05, origin[1] + 0.075, origin[2]), target)
    flash.data.energy = power
    flash.keyframe_insert(data_path="location", frame=frame_no)
    flash.keyframe_insert(data_path="rotation_euler", frame=frame_no)
    flash.data.keyframe_insert(data_path="energy", frame=frame_no)
scene.frame_set(list(cams).index(view) + 1)
scene.camera = cameras[view]
# Low window reflections break up on the tilted facets around the stream.
for index in range(4):
    spec = area(
        "Louvre glint",
        (-0.16, 1.04 + 0.091 * index, -1.899),
        (-0.17, 0.58, -0.68),
        7.6,
        (0.73, 0.91, 1),
        1.74,
        0.047,
    )
    spec.visible_camera = False
    spec.visible_transmission = False
    spec.data.diffuse_factor = 0
    spec.data.volume_factor = 0
# A shallow pocket of humid air, limited to the garden.
bpy.ops.mesh.primitive_cube_add(size=1, location=xyz((0, 1.83, -3.69)))
mist = bpy.context.object
mist.dimensions = (5.2, 2.69, 3.25)
mist.name = "Garden mist"
vol = bpy.data.materials.new("Droplet scatter")
vol.use_nodes = True
nt = vol.node_tree
vs = nt.nodes.new("ShaderNodeVolumeScatter")
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 3.2
v = nt.nodes.new("ShaderNodeMath")
v.operation = "MULTIPLY"
v.inputs[1].default_value = 0.047
nt.links.new(noise.outputs[0], v.inputs[0])
nt.links.new(v.outputs[0], vs.inputs["Density"])
vs.inputs["Anisotropy"].default_value = 0.34
output = nt.nodes.get("Material Output")
nt.nodes.remove(nt.nodes.get("Principled BSDF"))
nt.links.new(vs.outputs[0], output.inputs["Volume"])
mist.data.materials.append(vol)
# The open water mesh supplies Fresnel reflections and refraction. Below it,
# clear absorption volumes tint the long sight lines more than the shallow edges.
for name, center, diameter, strength in [
    ("Tub | mineral depth", (-0.14, 0.353, -0.66), (1.786, 0.762, 0.446), 3.6),
    ("Basin | mineral depth", (1.799, 0.905, -0.12), (0.394, 0.452, 0.069), 11.2),
]:
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(center))
    volume = bpy.context.object
    volume.name = name
    volume.dimensions = (diameter[0], diameter[1], diameter[2])
    fluid = bpy.data.materials.new(name)
    fluid.use_nodes = True
    tree = fluid.node_tree
    tree.nodes.remove(tree.nodes.get("Principled BSDF"))
    absorb = tree.nodes.new("ShaderNodeVolumeAbsorption")
    absorb.inputs["Color"].default_value = (0.084, 0.82, 0.69, 1)
    absorb.inputs["Density"].default_value = strength
    tree.links.new(absorb.outputs[0], tree.nodes.get("Material Output").inputs["Volume"])
    volume.data.materials.append(fluid)

# A thin, height-attenuated volume confined to the open top of the bath.
bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=18, location=xyz((-0.14, 0.69, -0.66)))
steam = bpy.context.object
steam.name = "Steam | rising from bath"
steam.scale = (0.88, 0.356, 0.365)
vap = bpy.data.materials.new("Vapour | curl")
vap.use_nodes = True
nt = vap.node_tree
nt.nodes.remove(nt.nodes.get("Principled BSDF"))
coord = nt.nodes.new("ShaderNodeTexCoord")
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 4.9
noise.inputs["Detail"].default_value = 4
noise.inputs["Distortion"].default_value = 1.25
nt.links.new(coord.outputs["Generated"], noise.inputs[0])
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.395
ramp.color_ramp.elements[1].position = 0.665
nt.links.new(noise.outputs[0], ramp.inputs[0])
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(coord.outputs["Generated"], sep.inputs[0])
atten = nt.nodes.new("ShaderNodeMapRange")
atten.inputs[1].default_value = 0.39
atten.inputs[2].default_value = 0.93
atten.inputs[3].default_value = 0.28
atten.inputs[4].default_value = 0
nt.links.new(sep.outputs["Z"], atten.inputs[0])
density = nt.nodes.new("ShaderNodeMath")
density.operation = "MULTIPLY"
nt.links.new(atten.outputs[0], density.inputs[0])
nt.links.new(ramp.outputs[0], density.inputs[1])
fog = nt.nodes.new("ShaderNodeVolumeScatter")
fog.inputs["Color"].default_value = (0.83, 0.96, 1, 1)
fog.inputs["Anisotropy"].default_value = 0.22
nt.links.new(density.outputs[0], fog.inputs["Density"])
nt.links.new(fog.outputs[0], nt.nodes.get("Material Output").inputs["Volume"])
steam.data.materials.append(vap)

# Sessile drops, some of which have merged into thin, gravity-drawn tails.
water = bpy.data.materials.new("Rain | air / water")
water.use_nodes = True
bsw = water.node_tree.nodes.get("Principled BSDF")
bsw.inputs["Transmission Weight"].default_value = 1
bsw.inputs["Roughness"].default_value = 0.045
bsw.inputs["IOR"].default_value = 1.333


def wet_mesh(name, points):
    verts = []
    faces = []
    for x, y, z, w, h, depth, shear in points:
        start = len(verts)
        for j in range(7):
            t = math.cos(j * math.pi / 6)
            r = math.sin(j * math.pi / 6) * (1 - 0.31 * t)
            for k in range(8):
                a = k * math.pi / 4
                verts.append(
                    (x + w * r * math.cos(a) + shear * t, -z + depth * r * math.sin(a), y + h * t)
                )
                if j:
                    b = start + 8 * j + k
                    c = start + 8 * j + (k + 1) % 8
                    faces.append((b - 8, b, c, c - 8))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    mesh.materials.append(water)
    add(name, mesh).visible_shadow = False


rng = random.uniform
drops = []
for _ in range(1050):
    x, y = rng(-1.175, 1.175), rng(0.945, 2.55)
    r = 0.00072 + 0.0069 * random.random() ** 4
    drops.append((x, y, -1.856, r, 1.23 * r, 0.76 * r, 0))
    if r > 0.004 and random.random() < 0.37:
        h = rng(0.013, 0.073)
        drops.append((x, y + h, -1.856, 0.00165, h, 0.0011, rng(-0.001, 0.001)))
wet_mesh("Condensation | beads and rivulets", drops)
wet_mesh(
    "Rain | streaks at 1-60 s",
    [
        (
            rng(-1.88, 1.88),
            rng(0.65, 3.14),
            rng(-3.45, -2.01),
            0.00106,
            rng(0.024, 0.092),
            0.00062,
            0.008,
        )
        for _ in range(540)
    ],
)


# Ten linear exposures, equal weight. No tonemapping or denoising per exposure.
def exposures(n):
    files = []
    if n <= 1:
        return files
    scene.render.use_persistent_data = True
    scene.render.use_compositing = False
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "16"
    cy.use_denoising = False
    for i in range(n):
        cy.seed = 232 + 211 * i
        scene.render.filepath = out + f"-{i + 1:02d}.exr"
        bpy.ops.render.render(write_still=True)
        files.append(scene.render.filepath)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    scene.render.use_compositing = True
    return files


def optics(files):
    tree = bpy.data.node_groups.new("Palm Bath | pocket zoom and CCD", "CompositorNodeTree")
    scene.compositing_node_group = tree
    tree.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")

    def node(kind, x, y=0):
        n = tree.nodes.new(kind)
        n.location = (x, y)
        return n

    link = tree.links.new

    def mix(a, b, f, mode, x, y=0):
        n = node("ShaderNodeMix", x, y)
        n.data_type = "RGBA"
        n.blend_type = mode
        n.inputs[0].default_value = f
        link(a, n.inputs[6])
        link(b, n.inputs[7])
        return n.outputs[2]

    if files:
        prev = None
        for i, file in enumerate(files):
            frame = node("CompositorNodeImage", -2600, -i * 310)
            frame.image = bpy.data.images.load(file)
            prev = (
                frame.outputs[0]
                if i == 0
                else mix(prev, frame.outputs[0], 1 / (i + 1), "MIX", -2340 + 190 * i, -230 * i)
            )
        dn = node("CompositorNodeDenoise", -340)
        link(prev, dn.inputs[0])
        raw = mix(dn.outputs[0], prev, 0.12, "MIX", -130)
    else:
        raw = node("CompositorNodeRLayers", -300).outputs[0]
    hal = node("CompositorNodeGlare", 0)
    hal.inputs["Type"].default_value = "Fog Glow"
    hal.inputs["Threshold"].default_value = 1.37
    hal.inputs["Strength"].default_value = 0.17
    hal.inputs["Size"].default_value = 0.48
    link(raw, hal.inputs[0])
    lens = node("CompositorNodeLensdist", 250)
    lens.inputs["Distortion"].default_value = 0.009
    lens.inputs["Dispersion"].default_value = 0.006
    lens.inputs["Fit"].default_value = True
    link(hal.outputs[0], lens.inputs[0])
    blur = node("CompositorNodeBlur", 480)
    blur.inputs["Size"].default_value = (1.14, 1.15)
    link(lens.outputs[0], blur.inputs[0])
    # Flat-field sensor response. Generate once per sensor resolution.
    w, h = scene.render.resolution_x, scene.render.resolution_y
    r = np.random.default_rng(2001)
    yy, xx = np.ogrid[-1 : 1 : h * 1j, -1 : 1 : w * 1j]
    gain = 1 - 0.105 * (xx**2 + yy**2)

    def sensor(name, rgb, offset):
        buf = np.ones((h, w, 4), np.float32)
        buf[:, :, :3] = rgb
        im = bpy.data.images.new(name, w, h, float_buffer=True)
        im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(buf.ravel())
        im.pack()
        field = node("CompositorNodeImage", offset, -390)
        field.image = im
        return field.outputs[0]

    noise = r.normal(0, 0.046, (h, w, 1)) + r.normal(0, 0.022, (h, w, 3))
    field = sensor("CCD | gain and falloff", gain[:, :, None] * [1.023, 1.012, 0.962] + noise, 660)
    signal = mix(blur.outputs[0], field, 1, "MULTIPLY", 880)
    dark = sensor(
        "CCD | read noise",
        r.normal(0.00165, 0.00133, (h, w, 1)) + r.normal(0, 0.0009, (h, w, 3)),
        1090,
    )
    final = mix(signal, dark, 1, "ADD", 1310)
    link(final, node("NodeGroupOutput", 1550).inputs[0])


def bake_room():
    # Only bake indirect diffuse. Window, practicals and flash cast real-time shadows.
    flash.hide_render = True
    # Keep the dynamic mineral depth and mist out of the diffuse atlas.
    for ob in scene.objects:
        if "mineral depth" in ob.name or ob.name.startswith("Steam |"):
            ob.hide_render = True
    atlas = bpy.data.images.new("Bath indirect", 1024, 1024, float_buffer=True)
    atlas.colorspace_settings.name = "Linear Rec.709"
    bpy.ops.object.select_all(action="DESELECT")
    for ob, entry in receivers:
        g = data["geometries"][entry["geo"]]
        uv = arr(g["lightUV"], 2)
        mesh = ob.data
        layers = mesh.uv_layers
        layer = layers.new(name="Indirect")
        layers[0].active_render = True
        for poly in mesh.polygons:
            # The stone top and splashback share a mesh. Collapse underside UVs.
            skip = entry["bake"] == "counter" and (
                abs(poly.center.y - 0.8415) > 0.0002 or poly.normal.y < 0.98
            )
            for loop in poly.loop_indices:
                layer.data[loop].uv = (0, 0) if skip else uv[mesh.loops[loop].vertex_index]
        nt = ob.active_material.node_tree
        target = nt.nodes.get("Irradiance")
        if not target:
            target = nt.nodes.new("ShaderNodeTexImage")
            target.name = "Irradiance"
            target.image = atlas
        nt.nodes.active = target
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
    assert len(receivers) == 8
    scene.render.bake.use_clear = True
    scene.render.bake.margin = 5
    scene.render.bake.margin_type = "EXTEND"
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"}, uv_layer="Indirect")
    # The web texture loader decodes sRGB to scene-linear before filtering.
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.color_mode = "RGB"
    atlas.save_render(filepath=out + ".png", scene=scene)
    print("Baked light receivers", len(receivers))


if os.getenv("PALM_BAKE"):
    bake_room()
else:
    files = exposures(int(os.getenv("PALM_FRAMES", "1")))
    if files:
        cy.samples = 1
    optics(files)
    if os.getenv("PALM_UV"):
        import runpy

        runpy.run_path(str(root / "scripts" / "palm_uv.py"))
    if os.getenv("PALM_PACK"):
        scene.render.filepath = "//Palm-Bath-"
        for screen in bpy.data.screens:
            for panel in screen.areas:
                if panel.type == "VIEW_3D":
                    panel.spaces.active.region_3d.view_perspective = "CAMERA"
                    panel.spaces.active.overlay.show_overlays = False
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=out + ".blend", compress=True)
    if not os.getenv("PALM_SAVE_ONLY"):
        scene.render.filepath = out + ".png"
        bpy.ops.render.render(write_still=True)
