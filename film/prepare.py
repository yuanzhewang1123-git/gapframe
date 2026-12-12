"""Create a five-angle, transparent-filmed studio with four wheel pivots.
Run using Blender's bpy package. No add-ons or downloaded models.
"""

from pathlib import Path
import sys
import numpy as np
import bpy
from mathutils import Vector, Matrix

# Import the same procedural geometry as the web studio.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import chassis as car

scene = car.scene
style = car.args.livery
out = car.args.out
views = ["hero", "side", "top", "chase", "low"]
labels = ["Front three-quarter", "Profile", "Overhead", "Rear three-quarter", "Nose"]
W = car.args.width
H = W // 2


def collection(name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


def place(obj, group):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    group.objects.link(obj)


def pivot(name, pos, group, size=0.21):
    o = bpy.data.objects.new(name, None)
    group.objects.link(o)
    o.location = pos
    o.empty_display_size = size
    o.empty_display_type = "PLAIN_AXES"
    return o


def main():
    shell = collection("01  /  Chassis")
    wheels = collection("02  /  Wheels")
    art = collection("03  /  Graphics")
    lamps = collection("04  /  Lights")
    lenses = collection("05  /  Cameras")
    root = pivot("CAR  /  " + style.upper(), (0, 0, 0), shell, 0.6)
    hubs = {}
    original = car.wheel

    def spin(x, y, z, width, s):
        before = set(scene.objects)
        original(x, y, z, width, s)
        bones = set(scene.objects) - before
        label = ("Front" if x > 0 else "Rear") + (" left" if y > 0 else " right")
        joint = pivot("Axis  /  " + label, (x, y, z), wheels)
        joint.parent = root
        hubs[(x > 0, y > 0)] = joint
        for piece in bones:
            place(piece, wheels)
            piece.parent = joint
            piece.matrix_parent_inverse = Matrix.Translation((-x, -y, -z))

    car.wheel = spin
    car.build_car()
    car.wheel = original
    assert len(hubs) == 4
    model = set(scene.objects)
    for o in model:
        if o.type not in ("MESH", "CURVE") or o.parent is not None:
            continue
        place(o, shell)
        o.parent = root
    car.graphics()
    for o in set(scene.objects) - model:
        if o.name.startswith("Sidewall type"):
            mid = sum((v.co for v in o.data.vertices), Vector((0, 0, 0))) / len(
                o.data.vertices
            )
            joint = hubs[(mid.x > 0, mid.y > 0)]
            place(o, wheels)
            o.parent = joint
            o.matrix_parent_inverse = Matrix.Translation(-joint.location)
        else:
            place(o, art)
            o.parent = root
    car.illuminate()
    for o in list(scene.objects):
        if o.type == "LIGHT":
            place(o, lamps)
    cam = car.setup()
    place(cam, lenses)
    scene.frame_start = 1
    scene.frame_end = len(views)
    scene.render.fps = 24
    scene.render.film_transparent = True
    scene.render.image_settings.compression = 60
    scene.render.use_stamp = False
    scene.render.use_stamp_filename = False
    scene.render.filepath = "//frames/" + style + "-"
    scene.render.threads_mode = "AUTO"
    scene.render.use_persistent_data = True
    scene.name = "Gapframe  /  " + style.upper()
    # Estimate each framing from the actual smoothed mesh vertices, not
    # an oversized world-space bounding box around the car.
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for ob in scene.objects:
        if ob.type not in ("MESH", "CURVE"):
            continue
        evaluated = ob.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        coords = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
        mesh.vertices.foreach_get("co", coords)
        model = np.array(evaluated.matrix_world)
        points.append(coords.reshape(-1, 3) @ model[:3, :3].T + model[:3, 3])
        evaluated.to_mesh_clear()
    points = np.concatenate(points)
    assert np.max(np.abs(points)) < 3.6
    cams = []
    for i, key in enumerate(views):
        c = cam if i == 0 else bpy.data.objects.new(labels[i], cam.data.copy())
        if i:
            lenses.objects.link(c)
        c.name = f"{i+1:02}  /  {labels[i]}"
        c.data.name = c.name
        car.compose(c, key)
        if key == "side":
            car.lookat(c, (0.44, -14.4, 1.16), (0.1, 0, 0.512))
        if key == "top":
            c.location = (0, 0, 11)
            c.rotation_euler = (0, 0, 0)
        R = np.array(c.rotation_euler.to_matrix())
        framed = (points - np.array(c.location)) @ R
        left, bottom = framed[:, :2].min(axis=0)
        right, top = framed[:, :2].max(axis=0)
        offset = Vector(((left + right) * 0.5, (top + bottom) * 0.5, 0))
        c.location += c.rotation_euler.to_matrix() @ offset
        c.data.ortho_scale = max((right - left) / 0.943, (top - bottom) * W / H / 0.933)
        c.data.display_size = 0.25
        marker = scene.timeline_markers.new(labels[i], frame=i + 1)
        marker.camera = c
        cams.append(c)
    scene.camera = cam
    scene.render.resolution_x = W
    scene.render.resolution_y = H
    scene.frame_set(1)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    for scr in bpy.data.screens:
        for area in scr.areas:
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = "MATERIAL"
            space.shading.light = "STUDIO"
            space.shading.show_cavity = True
            space.shading.show_object_outline = False
            space.region_3d.view_distance = 6.8
            space.region_3d.view_location = Vector((0, 0, 0.42))
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 10
    readme = bpy.data.texts.new("START HERE.txt")
    readme.write(
        "Gapframe | "
        + style.upper()
        + "\nOpen frames 1 to 5 for five camera angles. Press F12 to render a transparent PNG.\nRotate a wheel pivot around local Y. Rotate the CAR empty for the full model.\nChassis coordinates are in metres. +X is forward, +Z is up.\nIndependent artwork based on a fictional shared car. No real timing, association or endorsement.\nTeam and sponsor marks belong to their owners. Use the neutral version to avoid those marks.\n"
    )
    print(
        "Scene",
        style,
        len(points),
        len(scene.objects),
        "objects",
        len(art.objects),
        "graphics",
        flush=True,
    )
    if car.args.save:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(
            filepath=str((out / (style + ".blend")).resolve()), compress=True
        )
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 8
    for idx, key in enumerate(views):
        if key not in car.args.angle.split(","):
            continue
        dest = out / (style + "-" + key + ".png")
        scene.frame_set(idx + 1)
        assert scene.camera == cams[idx], (idx, scene.camera.name)
        scene.render.filepath = str(dest.resolve())
        bpy.ops.render.render(write_still=True)
        print("Rendered", dest.name, flush=True)


if __name__ == "__main__":
    main()
