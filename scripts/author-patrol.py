"""Turns the raw Patrol of scripts/build-patrol.mjs into an editable Blender file, and exports the GLB the game loads.

Do not start it by hand: node scripts/build-patrol.mjs, or with --export to export the Blender file as it is.
"""
import sys
from pathlib import Path

import bmesh
import bpy

root = Path(__file__).resolve().parents[1]
source, target = root / "art/vehicles/nissan-patrol.blend", root / "public/models/vehicles/nissan-patrol.glb"
args = sys.argv[sys.argv.index("--") + 1:]


def export():
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animations=False, export_yup=True, export_apply=True)
    print("nissan-patrol: exported")


def tidy(obj):
    """Joins pairs of triangles into four-sided faces, keeping the shading of every corner."""
    mesh = obj.data
    store = mesh.attributes.new("shade", "FLOAT_VECTOR", "CORNER")
    for i, normal in enumerate(mesh.corner_normals):
        store.data[i].vector = normal.vector
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=.12, angle_shape_threshold=.8)
    bm.to_mesh(mesh)
    bm.free()
    normals = [tuple(v.vector) for v in mesh.attributes["shade"].data]
    mesh.attributes.remove(mesh.attributes["shade"])
    mesh.normals_split_custom_set(normals)


def group_of(name):
    for start, group in (("Wheel", "Wheels"), ("Door", "Doors"), ("BackDoor", "Doors"), ("Headlight", "Lamps"), ("BrakeLight", "Lamps"), ("Plate", "Plates"), ("Interior", "Interior"), ("Steering", "Interior"), ("Wiper", "Wipers")):
        if name.startswith(start):
            return group
    return "Body"


if args[0] == "--export":
    export()
    sys.exit()

raw, picture = args
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.import_scene.gltf(filepath=raw, merge_vertices=True)

# A collection for each kind of part
scene = bpy.context.scene
groups = {}
for obj in list(bpy.data.objects):
    owner = obj
    while owner.parent and owner.parent.parent:
        owner = owner.parent
    name = "Body" if owner.parent is None else group_of(owner.name)
    if name not in groups:
        groups[name] = bpy.data.collections.new(name)
        scene.collection.children.link(groups[name])
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    groups[name].objects.link(obj)
    if obj.type == "MESH":
        obj.data.name = obj.name
        if "Plate_" not in obj.name and not obj.name.endswith("_Plate"):
            tidy(obj)
    else:
        obj.empty_display_type = "ARROWS"
        obj.empty_display_size = .15

# The number plate is a picture, packed into the file
plate = bpy.data.materials["Plate"]
image = bpy.data.images.load(picture)
image.pack()
image.filepath = "//patrol-plate.png"
texture = plate.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = image
plate.node_tree.links.new(texture.outputs["Color"], plate.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
for material in bpy.data.materials:
    material.diffuse_color = plate.diffuse_color if material == plate else material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
faces = [len(p.vertices) for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons]
print(f"nissan-patrol.blend: {len(faces)} faces, {faces.count(4)} of them four-sided")
export()
