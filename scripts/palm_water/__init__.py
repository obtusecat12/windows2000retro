# SPDX-License-Identifier: GPL-3.0-or-later
"""Live access to the native water and vapour nodes in Palm Bath."""

import bpy


def socket(material, node_type, key):
    if material and material.node_tree:
        for node in material.node_tree.nodes:
            if node.bl_idname == node_type:
                return node.inputs.get(key)
    return None


def controls(scene):
    for ob in scene.objects:
        mat = ob.active_material
        if not mat or not mat.node_tree:
            continue
        if mat.name.split(".")[0] == "pool":
            items = [
                ("水色", "ShaderNodeBsdfPrincipled", "Base Color"),
                ("透射", "ShaderNodeBsdfPrincipled", "Transmission Weight"),
                ("折射率", "ShaderNodeBsdfPrincipled", "IOR"),
                ("粗糙度", "ShaderNodeBsdfPrincipled", "Roughness"),
                ("微波纹强度", "ShaderNodeBump", "Strength"),
                ("微波纹密度", "ShaderNodeTexNoise", "Scale"),
            ]
            yield ("浴缸" if max(ob.dimensions) > 1 else "洗手池"), mat, items
        elif ob.name.startswith("Steam |"):
            yield "浴面蒸汽", mat, [
                ("浓度", "ShaderNodeMapRange", "To Min"),
                ("散射方向", "ShaderNodeVolumeScatter", "Anisotropy"),
                ("雾团密度", "ShaderNodeTexNoise", "Scale"),
                ("扰动", "ShaderNodeTexNoise", "Distortion"),
            ]


class PALMWATER_PT_optics(bpy.types.Panel):
    bl_idname = "PALMWATER_PT_optics"
    bl_label = "水与蒸汽"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Palm Bath"

    def draw(self, context):
        layout = self.layout
        items = list(controls(context.scene))
        if not items:
            layout.label(text="请先打开 Palm Bath 工程")
        for name, material, fields in items:
            box = layout.box()
            box.label(text=name)
            for label, node, param in fields:
                value = socket(material, node, param)
                if value is not None and not value.is_linked:
                    box.prop(value, "default_value", text=label, slider=True)


def register():
    bpy.utils.register_class(PALMWATER_PT_optics)


def unregister():
    bpy.utils.unregister_class(PALMWATER_PT_optics)
