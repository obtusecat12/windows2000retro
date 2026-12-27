"""Paint atlases on temporary welded geometry, leaving render UVs and normals untouched."""

import math
import os
from html import escape
from pathlib import Path

import bpy

out = Path(os.environ["PALM_UV"])
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
scene.view_layers[0].update()
swatches = ["#006595", "#bc4d27", "#267560", "#912457", "#896219", "#4941b0", "#348697", "#b03c4a"]


def write_svg(name, parts, w=2048, h=2048):
    with (out / (name + ".svg")).open("w") as file:
        print(
            f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 {w} {h}" width="{w}" height="{h}" fill="none" stroke-width=".66" stroke-linejoin="round">',
            file=file,
        )
        for i, (obj, layer) in enumerate(parts):
            label = escape(obj.name, quote=True)
            color = swatches[i % len(swatches)]
            print(
                f'<g inkscape:groupmode="layer" inkscape:label="{label}" id="part{i}" stroke="{color}"><title>{label}</title>',
                file=file,
            )
            edges = set()
            for poly in obj.data.polygons:
                pts = [
                    (round(layer.data[k].uv.x * w, 2), round((1 - layer.data[k].uv.y) * h, 2))
                    for k in poly.loop_indices
                ]
                for a, b in zip(pts, pts[1:] + pts[:1]):
                    if a != b:
                        edges.add(tuple(sorted([a, b])))
            print(
                '<path d="'
                + "".join(f"M{x},{y}L{u},{v}" for ((x, y), (u, v)) in sorted(edges))
                + '"/></g>',
                file=file,
            )
        print("</svg>", file=file)


def atlas(name):
    verts, faces, refs, parts = [], [], [], []
    seen = set()
    for ob in list(scene.objects):
        if ob.type != "MESH" or not ob.name.startswith(name + " | ") or ob.data in seen:
            continue
        mesh = ob.data
        seen.add(mesh)
        if not mesh.uv_layers:
            mesh.uv_layers.new(name="UVMap")
        if "Isla Verde label" in ob.name:
            write_svg("Isla-Verde-label", [(ob, mesh.uv_layers[0])], 1536, 1024)
        if any(
            n.type == "TEX_IMAGE" and n.image and "oil.webp" in (n.image.name + n.image.filepath)
            for n in ob.active_material.node_tree.nodes
        ):
            write_svg("Kukui-label", [(ob, mesh.uv_layers[0])], 1536, 1024)
        layer = mesh.uv_layers.get("Paint") or mesh.uv_layers.new(name="Paint", do_init=False)
        parts.append((ob, layer))
        mesh.uv_layers.active_index = 0
        mesh.uv_layers[0].active_render = True
        welded, remap = {}, []
        for v in mesh.vertices:
            p = tuple(round(c, 6) for c in v.co)
            if p not in welded:
                welded[p] = len(verts)
                verts.append(tuple(ob.matrix_world @ v.co))
            remap.append(welded[p])
        for f in mesh.polygons:
            face = tuple(remap[j] for j in f.vertices)
            if len(set(face)) == len(face):
                faces.append(face)
                refs.append((layer, f.loop_start))
    assert faces, name
    proxy = bpy.data.meshes.new("_unwrap")
    proxy.from_pydata(verts, [], faces)
    proxy.update()
    proxy.uv_layers.new()
    tmp = bpy.data.objects.new("_unwrap", proxy)
    scene.collection.objects.link(tmp)
    bpy.ops.object.select_all(action="DESELECT")
    tmp.select_set(True)
    bpy.context.view_layer.objects.active = tmp
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(65), island_margin=0.0025, scale_to_bounds=True
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = proxy.uv_layers.active.data
    assert len(refs) == len(proxy.polygons)
    for f, (layer, start), face in zip(proxy.polygons, refs, faces):
        assert tuple(f.vertices) == face
        for j, k in enumerate(f.loop_indices):
            layer.data[start + j].uv = uv[k].uv
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.meshes.remove(proxy)
    write_svg(name, parts)
    print("Paint", name, len(parts), len(refs), flush=True)


for group in ["Duck", "Wash", "Stool", "Caddy"]:
    atlas(group)
