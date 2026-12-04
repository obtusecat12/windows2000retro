#!/usr/bin/env python3
"""
AI High-Poly GLB -> Garnish-Protected PSX/PS2 Low-Poly Pipeline
(Blender 5.2+ LTS + PSX Retro Tools v1.8.0)

Pipeline:
  1. Import AI-generated high-poly GLB, center & normalize to ground plane (Z=0),
     and convert material to pure Unlit (Emission Strength = 1.0).
  2. Voxel Remesh (default voxel_size=0.0045) to fuse split UV seam vertices &
     non-manifold geometry while preserving thin details (cherry stem, straws, petals).
  3. Two-Pass Vertex-Group Exact-Budget Decimate:
       - Pass A: Collapse lower body (z < z_split) to ~body_tris (default 450 tris).
       - Pass B: Collapse upper detail/garnish (z >= z_split) so total = total_tris (default 1,100 tris).
     Followed by PSX Triangulate + Shade Flat.
  4. Smart UV Project + Zero-Circular-Dependency Selected-to-Active Cycles EMIT Bake (1024x1024).
  5. Crisp Retro Lo-Fi Texture Pass (512x512, 128-color Floyd-Steinberg + light JPEG q=72).
  6. Validate & export clean low-poly GLB (ready for Three.js / web / games).
  7. Apply PSX Retro Tools GTE Screen Snap (320x320) and render 360-deg transparent
     unlit frame sequences for both Smooth HD (640x640) and PS1 Pixelated (216x216 -> 3x).

Usage:
  blender --background --python build_cocktail_hd_gifs.py -- \
    --input path/to/highpoly.glb \
    --out-dir ./output
"""
import argparse
import io
import math
import os
import sys
import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="AI High-Poly GLB to PSX/PS2 Low-Poly + Turntable Pipeline")
    parser.add_argument("--input", required=True, help="Path to source high-poly GLB/GLTF model")
    parser.add_argument("--out-dir", default="./psx_out", help="Output directory for renders, textures, GLB & .blend")
    parser.add_argument("--voxel-size", type=float, default=0.0045, help="Voxel Remesh size (default: 0.0045)")
    parser.add_argument("--z-split", type=float, default=0.77, help="Z threshold separating body (<) and fine detail (>=)")
    parser.add_argument("--body-tris", type=int, default=450, help="Target triangle budget for body zone (default: 450)")
    parser.add_argument("--total-tris", type=int, default=1100, help="Target total triangle count (default: 1100)")
    parser.add_argument("--bake-res", type=int, default=1024, help="High-to-low EMIT bake resolution (default: 1024)")
    parser.add_argument("--lofi-res", type=int, default=512, help="Final retro lo-fi texture resolution (default: 512)")
    parser.add_argument("--lofi-colors", type=int, default=128, help="Quantized palette size for lo-fi texture (default: 128)")
    parser.add_argument("--jpeg-quality", type=int, default=72, help="Subtle JPEG compression pass quality (default: 72)")
    parser.add_argument("--gte-res", type=int, default=320, help="PSX GTE Screen Snap grid resolution (default: 320)")
    parser.add_argument("--frames", type=int, default=30, help="Number of 360-deg turntable frames (default: 30)")
    parser.add_argument("--smooth-res", type=int, default=640, help="Smooth HD render resolution (default: 640)")
    parser.add_argument("--pixel-res", type=int, default=216, help="PS1 pixelated base render resolution (default: 216)")
    return parser.parse_args(argv)


def center_and_normalize_mesh(obj):
    bpy.context.view_layer.update()
    bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    cx = 0.5 * (min(v.x for v in bb) + max(v.x for v in bb))
    cy = 0.5 * (min(v.y for v in bb) + max(v.y for v in bb))
    min_z = min(v.z for v in bb)
    max_z = max(v.z for v in bb)
    for v in obj.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= min_z
    obj.data.update()
    obj.location = (0.0, 0.0, 0.0)
    height = max_z - min_z
    width = max(max(v.x for v in bb) - min(v.x for v in bb), max(v.y for v in bb) - min(v.y for v in bb))
    return height, width


def setup_unlit_transparent_cycles(scene, res_x, res_y, samples=4, hard_edge=False):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 1
    scene.cycles.diffuse_bounces = 0
    scene.cycles.glossy_bounces = 0
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 4

    scene.render.film_transparent = True
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    if hard_edge:
        scene.cycles.pixel_filter_type = "BOX"
        scene.cycles.filter_width = 0.01
    else:
        scene.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
        scene.cycles.filter_width = 1.4

    if scene.world is None:
        scene.world = bpy.data.worlds.new("UnlitWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs["Strength"].default_value = 0.0


def setup_camera(scene, height, width):
    cam_data = bpy.data.cameras.new("TurntableCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("TurntableCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    dist = max(height * 1.92, width * 2.35)
    cam_obj.location = (0.0, -dist, height * 0.64)
    target = Vector((0.0, 0.0, height * 0.51))
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    return cam_obj


def make_highpoly_unlit(mat):
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    base_tex = next((l.from_node for l in bsdf.inputs["Base Color"].links if l.from_node.type == "TEX_IMAGE"), None)
    if base_tex is None:
        base_tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE")
    for s in ("Metallic", "Roughness", "Normal", "Alpha"):
        if s in bsdf.inputs:
            for l in list(bsdf.inputs[s].links):
                nt.links.remove(l)
    bsdf.inputs["Roughness"].default_value = 1.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 1.0
        nt.links.new(base_tex.outputs["Color"], bsdf.inputs["Emission Color"])


def make_lofi_texture(src_png: str, dst_png: str, res: int = 512, colors: int = 128, jpeg_q: int = 72):
    """Downscale, apply Floyd-Steinberg color quantization and subtle JPEG warmth."""
    from PIL import Image, ImageEnhance

    img = Image.open(src_png).convert("RGB")
    img = img.resize((res, res), Image.LANCZOS)
    img = ImageEnhance.Color(img).enhance(1.03)
    img = img.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=jpeg_q)
    buf.seek(0)
    Image.open(buf).convert("RGB").save(dst_png)
    print(f"Created {res}x{res} {colors}-color retro lo-fi texture -> {dst_png}")


def main():
    args = parse_args()
    out_dir = os.path.abspath(args.out_dir)
    frames_smooth = os.path.join(out_dir, f"frames_smooth_{args.smooth_res}")
    frames_pixel = os.path.join(out_dir, f"frames_pixel_{args.pixel_res}")
    os.makedirs(frames_smooth, exist_ok=True)
    os.makedirs(frames_pixel, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Re-enable PSX Retro Tools extension after factory reset
    has_psx = True
    try:
        bpy.ops.preferences.addon_enable(module="bl_ext.user_default.psx_retro_tools")
    except Exception as exc:
        print(f"WARNING: PSX Retro Tools extension not found ({exc}); falling back to native Blender ops.")
        has_psx = False

    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))
    scene = bpy.context.scene
    high_obj = next(o for o in bpy.data.objects if o.type == "MESH")
    high_obj.name = "Model_High"
    orig_tris = sum(len(p.vertices) - 2 for p in high_obj.data.polygons)
    height, width = center_and_normalize_mesh(high_obj)
    make_highpoly_unlit(high_obj.data.materials[0])
    cam = setup_camera(scene, height, width)

    # 1. High-poly reference preview
    setup_unlit_transparent_cycles(scene, args.smooth_res, args.smooth_res, samples=4, hard_edge=False)
    scene.render.filepath = os.path.join(out_dir, f"preview_original_{args.smooth_res}.png")
    bpy.ops.render.render(write_still=True)

    # 2. Voxel Remesh (fuses split AI GLB seam vertices into 100% watertight mesh)
    low_obj = high_obj.copy()
    low_obj.data = high_obj.data.copy()
    low_obj.name = "Model_Low"
    low_obj.data.materials.clear()
    bpy.context.collection.objects.link(low_obj)

    bpy.ops.object.select_all(action="DESELECT")
    low_obj.select_set(True)
    bpy.context.view_layer.objects.active = low_obj

    rem = low_obj.modifiers.new("VoxelRetopo", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = args.voxel_size
    rem.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier=rem.name)
    rem_tris = sum(len(p.vertices) - 2 for p in low_obj.data.polygons)
    print(f"Voxel Remesh ({args.voxel_size}): {len(low_obj.data.vertices)} verts, ~{rem_tris} tris")

    # 3. Two-Pass Vertex-Group Exact-Budget Decimate
    vg_body = low_obj.vertex_groups.new(name="Body_Only")
    vg_detail = low_obj.vertex_groups.new(name="Detail_Only")
    body_idx = [v.index for v in low_obj.data.vertices if v.co.z < args.z_split]
    detail_idx = [v.index for v in low_obj.data.vertices if v.co.z >= args.z_split]
    vg_body.add(body_idx, 1.0, "REPLACE")
    vg_detail.add(detail_idx, 1.0, "REPLACE")

    body_frac = len(body_idx) / max(1, len(low_obj.data.vertices))
    detail_tris_est = rem_tris * (1.0 - body_frac)

    # Pass A: Collapse body zone to ~body_tris
    dec_body = low_obj.modifiers.new("Decimate_Body", "DECIMATE")
    dec_body.decimate_type = "COLLAPSE"
    dec_body.vertex_group = vg_body.name
    dec_body.invert_vertex_group = False
    dec_body.vertex_group_factor = 1.0
    dec_body.ratio = min(1.0, (detail_tris_est + float(args.body_tris)) / max(1.0, float(rem_tris)))
    dec_body.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec_body.name)

    after_body_tris = sum(len(p.vertices) - 2 for p in low_obj.data.polygons)
    print(f"After Body Decimate: {after_body_tris} tris")

    # Pass B: Collapse detail zone down to exact total_tris budget
    dec_detail = low_obj.modifiers.new("Decimate_Detail", "DECIMATE")
    dec_detail.decimate_type = "COLLAPSE"
    dec_detail.vertex_group = vg_detail.name
    dec_detail.invert_vertex_group = False
    dec_detail.vertex_group_factor = 1.0
    dec_detail.ratio = min(1.0, float(args.total_tris) / max(1.0, float(after_body_tris)))
    dec_detail.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec_detail.name)

    if has_psx:
        bpy.ops.object.psx_triangulate()
    else:
        tri = low_obj.modifiers.new("Triangulate", "TRIANGULATE")
        bpy.ops.object.modifier_apply(modifier=tri.name)

    for p in low_obj.data.polygons:
        p.use_smooth = False
    low_obj.data.validate(verbose=False)

    new_verts = len(low_obj.data.vertices)
    new_faces = len(low_obj.data.polygons)
    new_tris = sum(len(p.vertices) - 2 for p in low_obj.data.polygons)
    print(f"DETAIL-PROTECTED LOW-POLY: {orig_tris} -> {new_tris} tris ({new_verts} verts)")

    # 4. Smart UV + Zero-Circular-Dependency High-to-Low EMIT Bake
    if not low_obj.data.uv_layers:
        low_obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.025)
    bpy.ops.object.mode_set(mode="OBJECT")

    bake_img = bpy.data.images.new(f"CleanBake_{args.bake_res}", width=args.bake_res, height=args.bake_res, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"

    low_mat = bpy.data.materials.new("PSX_HD_Unlit_Mat")
    low_mat.use_nodes = True
    nt = low_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (500, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # IMPORTANT: Keep bake target node UNLINKED during bake to avoid circular dependency!
    bake_target = nt.nodes.new("ShaderNodeTexImage")
    bake_target.location = (-260, 0)
    bake_target.image = bake_img
    nt.nodes.active = bake_target
    low_obj.data.materials.append(low_mat)

    bpy.ops.object.select_all(action="DESELECT")
    high_obj.select_set(True)
    low_obj.select_set(True)
    bpy.context.view_layer.objects.active = low_obj

    scene.cycles.samples = 10
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.012
    scene.render.bake.max_ray_distance = 0.045
    scene.render.bake.margin = 16
    bpy.ops.object.bake(type="EMIT")

    bake_path = os.path.join(out_dir, f"bake_{args.bake_res}.png")
    bake_img.filepath_raw = bake_path
    bake_img.file_format = "PNG"
    bake_img.save()

    # 5. Crisp Retro Lo-Fi Texture Pass
    lofi_path = os.path.join(out_dir, f"lofi_{args.lofi_res}.png")
    make_lofi_texture(bake_path, lofi_path, res=args.lofi_res, colors=args.lofi_colors, jpeg_q=args.jpeg_quality)

    lofi_img = bpy.data.images.load(lofi_path)
    lofi_img.colorspace_settings.name = "sRGB"
    lofi_img.pack()
    bake_target.image = lofi_img
    bake_target.extension = "EXTEND"
    bake_target.interpolation = "Linear"

    bsdf.inputs["Roughness"].default_value = 1.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 1.0
        nt.links.new(bake_target.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bake_target.outputs["Color"], bsdf.inputs["Base Color"])

    high_obj.hide_render = True
    high_obj.hide_viewport = True

    # 6. Export clean low-poly GLB BEFORE applying runtime GTE screen-snap modifier
    glb_out = os.path.join(out_dir, "model_lowpoly_psx.glb")
    bpy.ops.object.select_all(action="DESELECT")
    low_obj.select_set(True)
    bpy.context.view_layer.objects.active = low_obj
    bpy.ops.export_scene.gltf(
        filepath=glb_out,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
    )
    print(f"Exported clean low-poly GLB -> {glb_out}")

    # 7. Apply PSX Retro Tools GTE Screen Snap (omit Texture Distort on Smart UV atlases)
    if has_psx and args.gte_res > 0:
        scene.psx_gte_props.camera = cam
        scene.psx_gte_props.grid_mode = "CUSTOM"
        scene.psx_gte_props.custom_w = args.gte_res
        scene.psx_gte_props.custom_h = args.gte_res
        scene.psx_gte_props.rounding = "ROUND"
        res = bpy.ops.psx_gte_snap.apply()
        print(f"Applied PS1 GTE Screen Snap ({args.gte_res}x{args.gte_res}):", res)

    scene.frame_start = 1
    scene.frame_end = args.frames
    low_obj.rotation_mode = "XYZ"

    blend_out = os.path.join(out_dir, "model_psx_hd_b5.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_out)
    print(f"Saved Blender project -> {blend_out}")

    # Version A: Smooth HD Transparent Turntable
    bake_target.interpolation = "Linear"
    setup_unlit_transparent_cycles(scene, args.smooth_res, args.smooth_res, samples=4, hard_edge=False)
    for f in range(args.frames):
        scene.frame_set(f + 1)
        low_obj.rotation_euler.z = (f / args.frames) * 2.0 * math.pi
        bpy.context.view_layer.update()
        scene.render.filepath = os.path.join(frames_smooth, f"frame_{f:02d}.png")
        bpy.ops.render.render(write_still=True)

    # Version B: Pixelated PS1 Simulation Transparent Turntable
    bake_target.interpolation = "Closest"
    setup_unlit_transparent_cycles(scene, args.pixel_res, args.pixel_res, samples=4, hard_edge=True)
    for f in range(args.frames):
        scene.frame_set(f + 1)
        low_obj.rotation_euler.z = (f / args.frames) * 2.0 * math.pi
        bpy.context.view_layer.update()
        scene.render.filepath = os.path.join(frames_pixel, f"frame_{f:02d}.png")
        bpy.ops.render.render(write_still=True)

    with open(os.path.join(out_dir, "stats.txt"), "w") as sf:
        sf.write(f"orig_tris={orig_tris}\nnew_verts={new_verts}\nnew_faces={new_faces}\nnew_tris={new_tris}\n")
    print("Done! Run pack_cocktail_hd_gifs.py next to assemble transparent GIFs.")


if __name__ == "__main__":
    main()
