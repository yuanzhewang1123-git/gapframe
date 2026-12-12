"""A staged, two-car line-crossing sequence for the Gapframe Bay Circuit demo.
Render with bpy 5.2.5. Run prepare.py for sf26 and w17 first. The lenses,
lane spacing, lighting, speed and car positions between readings are illustrative.
"""

import argparse
import os
from math import pi, sin, cos, radians
from pathlib import Path
import bpy
from mathutils import Vector, Quaternion
import numpy as np
from timing import (
    load_story,
    shot,
    fps,
    gate,
    first,
    duration,
    lane,
    lens,
    held_frame,
)

ap = argparse.ArgumentParser()
ap.add_argument("--models", type=Path, default=Path("models"))
ap.add_argument("--out", type=Path, default=Path("raw"))
ap.add_argument("--frames", default="0:720")
ap.add_argument("--width", type=int, default=1920)
ap.add_argument("--samples", type=int, default=12)
ap.add_argument("--threads", type=int, default=min(9, os.cpu_count() or 4))
ap.add_argument("--metal", action="store_true")
ap.add_argument("--portrait", action="store_true")
ap.add_argument("--skip", action="store_true")
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
data = load_story()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
if args.metal:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    assert any(d.type == "METAL" for d in prefs.devices)
    for device in prefs.devices:
        device.use = device.type == "METAL"
    scene.cycles.device = "GPU"
scene.cycles.samples = args.samples
scene.cycles.max_bounces = 5
scene.cycles.glossy_bounces = 3
scene.cycles.diffuse_bounces = 1
scene.cycles.use_denoising = True
scene.cycles.sample_clamp_indirect = 3
scene.cycles.use_animated_seed = False
scene.cycles.seed = 31
scene.render.threads_mode = "FIXED"
scene.render.threads = args.threads
scene.render.fps = fps
scene.render.use_motion_blur = True
scene.render.motion_blur_shutter = 0.64
long, short = args.width, round(args.width * 9 / 16)
scene.render.resolution_x = short if args.portrait else long
scene.render.resolution_y = long if args.portrait else short
scene.render.resolution_percentage = 100
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "8"
scene.render.image_settings.compression = 28
scene.render.use_stamp = False
scene.render.use_stamp_filename = False
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = -0.49
scene.world = bpy.data.worlds.new("Dusk")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.038, 0.055, 0.096, 1)
bg.inputs["Strength"].default_value = 0.42


def newob(name, data, group=scene.collection):
    o = bpy.data.objects.new(name, data)
    group.objects.link(o)
    return o


def lookat(o, pt, roll=0):
    o.rotation_euler = (
        (Vector(pt) - o.location).to_track_quat("-Z", "Y") @ Quaternion((0, 0, 1), roll)
    ).to_euler()


def load_car(key, style):
    # Append only geometry collections. Editable wheel pivots carry the decals.
    with bpy.data.libraries.load(
        str(args.models / style / (style + ".blend")), link=False
    ) as (src, dst):
        dst.collections = [k for k in src.collections if k[:2] in ("01", "02", "03")]
    group = bpy.data.collections.new(key)
    scene.collection.children.link(group)
    for c in dst.collections:
        group.children.link(c)
    root = next(x for x in group.all_objects if x.name.startswith("CAR  /"))
    axles = [o for o in group.all_objects if o.name.startswith("Axis  /")]
    assert len(axles) == 4
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    front = -1.0
    for ob in group.all_objects:
        if ob.type not in ("MESH", "CURVE"):
            continue
        obj = ob.evaluated_get(graph)
        m = obj.to_mesh()
        p = np.empty(len(m.vertices) * 3, dtype=np.float32)
        m.vertices.foreach_get("co", p)
        w = np.array(obj.matrix_world)
        front = max(front, float((p.reshape(-1, 3) @ w[0, :3] + w[0, 3]).max()))
        obj.to_mesh_clear()
    print(
        key, style, len(group.all_objects), "parts", "nose", round(front, 5), flush=True
    )
    assert 2.45 < front < 3.15
    return root, axles, front


cars = {k: load_car(k, v) for k, v in (("red", "sf26"), ("silver", "w17"))}


def pose(key, x, y, travel):
    root, axles, _ = cars[key]
    root.location = (x, y, 0)
    for a in axles:
        a.rotation_euler = (0, travel / 0.361, 0)


def material(name, col, rough=0.4, metal=0, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emission:
        b.inputs["Emission Color"].default_value = (*col, 1)
        b.inputs["Emission Strength"].default_value = emission
    return m


def tarmac():
    m = material("Graphite aggregate", (0.037, 0.042, 0.055), 0.38, 0.13)
    tree = m.node_tree
    principled = tree.nodes.get("Principled BSDF")
    connect = tree.links.new
    pos = tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    vec = tree.nodes.new("ShaderNodeVectorMath")
    vec.operation = "MULTIPLY"
    vec.inputs[1].default_value = (1, 2.2, 1)
    connect(pos, vec.inputs[0])
    noise = tree.nodes.new("ShaderNodeTexNoise")
    connect(vec.outputs[0], noise.inputs[0])
    noise.inputs["Scale"].default_value = 72
    noise.inputs["Detail"].default_value = 2.0
    noise.inputs["Roughness"].default_value = 0.73
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.0029, 0.0047, 0.0096, 1)
    ramp.color_ramp.elements[1].color = (0.033, 0.041, 0.057, 1)
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[1].position = 0.72
    connect(noise.outputs["Fac"], ramp.inputs["Fac"])
    connect(ramp.outputs[0], principled.inputs["Base Color"])
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.002
    connect(noise.outputs["Fac"], bump.inputs["Height"])
    connect(bump.outputs["Normal"], principled.inputs["Normal"])
    # Stretch the track texture in tracking shots for shutter-speed direction.
    return m, vec, principled


def block(name, xyz, dims, m, group=scene.collection):
    x, y, z = [v * 0.5 for v in dims]
    points = [
        (a * x, b * y, c * z)
        for c in (-1, 1)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7)] + [
        (k, (k + 1) % 4, (k + 1) % 4 + 4, k + 4) for k in range(4)
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.materials.append(m)
    obj = newob(name, mesh, group)
    obj.location = xyz
    return obj


pan = newob("Moving pit lane", None)


def area(name, loc, aim, w, h, power, color, roll=0):
    light = bpy.data.lights.new(name, "AREA")
    light.shape = "RECTANGLE"
    light.energy = power
    light.color = color
    light.size = w
    light.size_y = h
    obj = newob(name, light)
    obj.location = loc
    lookat(obj, aim, roll)
    return obj


def gradient(x):
    return 0.5 - 0.5 * cos(pi * max(0, min(1, x)))


white = (0.903, 0.945, 1)
warm = (1, 0.924, 0.838)
cold = (0.6, 0.792, 1)
scarlet = (1, 0.036, 0.037)
cyan = (0.089, 0.966, 0.85)
road, texture, grain = tarmac()
plane = block("Rubber track", (0, 0, -0.060), (680, 120, 0.12), road)
dark = material("Track seams", (0.004, 0.006, 0.01), 0.5, 0.14)
paint = material("Timing line", (0.882, 0.927, 1), 0.37, 0.13, 0.26)
silverline = material("Shoulder", (0.284, 0.32, 0.39), 0.42, 0.28)
ink = material("Anodized", (0.021, 0.027, 0.044), 0.3, 0.55)
whitebar = material("Lamp", (0.755, 0.826, 1), 0.18, 0.31, 5.9)
redbar = material("Red lamp", (0.98, 0.007, 0.006), 0.22, 0.36, 3.1)
dimbar = material("Edge", (0.143, 0.179, 0.236), 0.25, 0.16, 1)
tealbar = material("Cool lamp", (0.021, 0.74, 0.757), 0.2, 0.27, 2.12)
strip = scene.collection.children
line = bpy.data.collections.new("Timing stripe")
strip.link(line)
block("Line", (0, 0, 0.0008), (0.040, 6.04, 0.0015), paint, line)
block("Checkered band", (0.124, 0, 0.00054), (0.192, 6.04, 0.001), dark, line)
for k in range(60):
    block(
        "Checkered",
        (0.076 + 0.096 * (k % 2), 0.10 * (k - 29.5), 0.0015),
        (0.096, 0.10, 0.00085),
        paint,
        line,
    )
for s in [1, -1]:
    block("Kerb", (0, s * 3.05, 0.0005), (236, 0.046, 0.001), silverline)
    block("Edge trim", (0, s * 3.35, 0.00052), (236, 0.025, 0.001), dimbar)
    block("Inlay", (0, s * 3.2, 0.0005), (236, 0.18, 0.001), ink)
    for k in range(39):
        block(
            "Rubber inlay",
            ((k - 19) * 0.71, s * 3.2, 0.0011),
            (0.40, 0.18, 0.0012),
            silverline if k % 3 == 1 else dark,
            line,
        )
for k in range(-10, 11):
    if k:
        block(
            "Lane mark",
            (k * 1.10, 0, 0.0006),
            (0.476, 0.023, 0.00082),
            silverline,
            line,
        )
# Long reflective pit wall with integrated horizontal strips and recessed lights.
prior = set(scene.objects)
block("Pit wall", (0, 6.7, 1.356), (310, 0.66, 2.712), ink)
block("Roofline", (0, 8.96, 3.402), (310, 5.5, 0.14), dark)
block("Pit glass", (0, 7.336, 1.666), (310, 0.33, 3.336), dark)
for z in (0.174, 0.345, 0.97, 1.585, 2.138, 2.7, 3.29):
    block(
        "Metal rib",
        (0, 6.33, z),
        (302, 0.09, 0.040),
        silverline if z == 0.345 else dark,
    )
for k in range(-34, 35):
    x = k * 4.27
    block("Pit divider", (x, 6.347, 1.71), (0.079, 0.11, 3.37), dark)
    block(
        "Top light",
        (x, 6.281, 2.633),
        (3.87, 0.021, 0.049),
        whitebar if k % 3 else dimbar,
    )
    block("Light trace", (x + 0.28, 6.282, 0.39), (3.58, 0.028, 0.030), redbar)
    block("Light trace", (x - 0.22, 6.282, 0.45), (2.766, 0.02, 0.012), dimbar)
    if k % 3 == 1:
        for i in range(7):
            block(
                "Garage louvre",
                (x + 0.284, 6.284, 1.486 + 0.085 * i),
                (3.12, 0.061, 0.047),
                dimbar if i in (4, 0) else silverline,
            )
    elif k % 3 == 0:
        for i in range(9):
            ob = block(
                "Grid",
                (x - 0.9 + i * 0.207, 6.282, 1.254),
                (0.059, 0.017, 1.16),
                dark if i % 2 else silverline,
            )
            ob.rotation_euler.y = radians(22)
    else:
        for i in range(3):
            block(
                "Pod lamp",
                (x - 0.451, 6.271, 1.237 + 0.256 * i),
                (1.643, 0.042, 0.066),
                whitebar if i == 2 else dimbar,
            )
for s in (1,):
    for k in range(-8, 9):
        x = 7 * k
        block("Long wall post", (x, s * 7.225, 4.537), (0.089, 0.108, 4.19), dark)
        block("Grandstand", (x, s * 10.206, 5.46), (6.88, 6.9, 0.199), ink)
        block("Rafter", (x, s * 7.222, 4.85), (5.77, 0.12, 0.068), dimbar)
        block("Luminaires", (x, s * 7.225, 5.341), (6.331, 0.14, 0.086), whitebar)
        if k % 2 == 1:
            block("Downlight", (x, s * 8.254, 7.053), (3.466, 0.23, 0.218), whitebar)
            block("Bank", (x, s * 8.365, 6.262), (0.116, 0.15, 1.897), ink)
for geo in set(scene.objects) - prior:
    geo.parent = pan
# Silver reflectors, sun strips and low red kick, physical area lights in the set.
key = area("Main", (-1.19, -2.98, 6.15), (0, -1, 0.42), 7.3, 3.02, 1025, warm, 0.45)
edge = area("Rim", (1.34, 3.653, 4.74), (0, 0, 0.24), 9.21, 0.714, 1486, cold, 0.21)
front = area(
    "Nose", (5.131, -1.458, 2.46), (0, -0.56, 0.39), 0.476, 5.021, 365, white, 0.071
)
rear = area(
    "Rear", (-5.247, -0.4, 2.944), (0, -0.56, 0.38), 0.39, 5.132, 515, cold, 0.1
)
rod = area("Race strip", (-0.1, 0.5, 6.877), (0, 0, 0), 0.889, 5.052, 367, white, 0.37)
fill = area("Low", (1, -6.002, 1.337), (0, -1, 0.39), 8.374, 0.455, 153, cold)
kicker = area("Tail", (-3.46, -4.71, 1.15), (0, -1, 0.37), 3.77, 0.23, 212, scarlet)
rim = area("Back", (-2.09, 5.775, 1.22), (0, 1, 0.31), 7.226, 0.319, 196, cyan)
trav = area("Glint", (-1, 2.418, 3.35), (0, 0, 0), 0.31, 3.549, 388, white, 0.72)
clock_light = area(
    "Timing gantry", (0, 0.65, 4.542), (0, 0, 0.1), 0.884, 7.44, 178, white, -0.04
)
d = bpy.data.cameras.new("Track lens")
cam = newob("Camera", d)
scene.camera = cam
d.sensor_width = 36


def film(pos, aim, lens, roll=0, focal=None, fstop=1.9):
    cam.location = pos
    lookat(cam, aim, radians(roll))
    d.type = "PERSP"
    d.lens = lens
    d.dof.use_dof = focal is not None
    if focal is not None:
        d.dof.focus_distance = (Vector(focal) - cam.location).length
        d.dof.aperture_fstop = fstop
        d.dof.aperture_blades = 7


def timeview():
    d.type = "ORTHO"
    d.dof.use_dof = False
    d.ortho_scale, x, y = lens(args.portrait)
    cam.location = (x, y, 14.5)
    cam.rotation_euler = (0, 0, -pi / 2 if args.portrait else 0)


def phone_camera(keyshot, n):
    # A nose-on opening, close rear-to-front tracking shot and high finish.
    # Chassis motion and the times at the gate are shared with the wide cut.
    if keyshot == "intro":
        q = n / 84
        film(
            (7.92 + 2.43 * q, -3.35 - 0.77 * q, 1.66 + 2.55 * q),
            (1.14 + 0.41 * q, 0.17 + 0.05 * q, 0.643 + 0.29 * q),
            32.4 - 1.95 * q,
            -6.3 + 2.1 * q,
            (0.76, -0.62, 0.48),
            2.5,
        )
    elif keyshot == "chase":
        q = (n - 240) / 180
        f = gradient(0.04 + 0.92 * q)
        a = radians(-58 + 121 * f)
        r = 6.12 + 3.97 * (1 - (1 - q) ** 3)
        film(
            (r * sin(a), -r * cos(a) - 0.49, 1.15 + 3.02 * f),
            (-0.38 * cos(pi * q), -0.46, 0.69 + 0.246 * f),
            38.45 - 3.69 * q - 3.88 * sin(pi * q) ** 2,
            -6 + 10 * f,
            (0.29, -0.64, 0.52),
            2.38,
        )
    else:
        q = (n - 600) / 120
        film(
            (10.96 + 1.51 * q, -7.02 - 1.11 * q, 8.87 + 1.02 * q),
            (1.1 + 0.25 * q, -0.05, 0.73),
            41.1 + 1.46 * q,
            -4.25 + 2.19 * q,
            (1.34, -0.97, 0.38),
            4.0,
        )


def setup(n):
    keyshot = shot(n)
    t = n / fps
    line.hide_render = keyshot not in first
    # The overhead camera is fixed. Keep one lane for each car throughout.
    if keyshot in first:
        timeview()
        for name in cars:
            x = gate(data, keyshot, name, t) - cars[name][2]
            pose(name, x, lane[name], x)
        texture.inputs[1].default_value = (1, 1.218, 1)
        grain.inputs["Metallic"].default_value = 0.06
        grain.inputs["Roughness"].default_value = 0.604
        grain.inputs["Specular IOR Level"].default_value = 0.074
        key.data.energy = 800
        front.data.energy = 145
        rear.data.energy = 205
        pan.location.x = 0
        plane.location.x = 0
        trav.location = (1.5, 1.442, 5)
        lookat(trav, (1.5, 0, 0), 0.05)
        clock_light.data.energy = 240
        scene.view_settings.exposure = -0.616
        return
    clock_light.data.energy = 0
    grain.inputs["Metallic"].default_value = 0.18
    grain.inputs["Roughness"].default_value = 0.305
    grain.inputs["Specular IOR Level"].default_value = 0.218
    key.data.energy = 902
    front.data.energy = 348
    rear.data.energy = 483
    scene.view_settings.exposure = -0.588
    if keyshot == "intro":
        # Low wide front on the two cars. Silver is in the far lane.
        q = n / 84
        f = gradient(q)
        pose("red", -0.736 + 0.44 * q, -1.38, t * 19.82)
        pose("silver", 1.11 + 0.33 * q, 1.38, t * 19.82)
        film(
            (5.267 + 1.45 * q, -4.541 - 1.991 * q, 1.052 + 0.552 * q),
            (0.713 - 0.219 * q, 0.37 + 0.219 * q, 0.675 + 0.126 * q),
            51.7 - 4 * f,
            -4 + 1.3 * q,
            (0.76, -0.906, 0.457),
            1.54,
        )
        travel = 19.82 * (t - 0.88)
        glint = 4 - 7 * q
    elif keyshot == "chase":
        q = (n - 240) / 180
        f = gradient(0.075 + 0.85 * q)
        # Red alone in a tracking orbit. No invented in-lap pass is shown.
        pose("red", 0, -0.481, t * 23.401)
        pose("silver", -90, 2, 0)
        a = radians(-44 + 81 * f)
        distance = 5.456 + 4.173 * (1 - (1 - q) ** 3)
        pos = (
            distance * sin(a),
            distance * -cos(a) - 0.505,
            1.013 + 1.61 * f + 0.109 * sin(pi * q),
        )
        target = (0.19 * cos(pi * q), -0.431, 0.926 + 0.118 * f)
        film(
            pos, target, 52.507 - 5.9 * q, -3.9 + 5.73 * f, (0.064, -0.612, 0.412), 1.92
        )
        travel = (t - 6.875) * 23.401
        glint = 4.19 * cos(q * 2 * pi)
    else:
        q = (n - 600) / 120
        pose("red", 1.764 + 0.553 * q, -1.254, t * 15.612)
        pose("silver", -0.945 - 0.642 * q, 1.85, t * 15.612)
        film(
            (7.67 + 0.537 * q, -13.642 - 0.8 * q, 6.17 + 0.46 * q),
            (-1.649 + 0.208 * q, 0.072, 0.311),
            44.7 + 1.03 * q,
            -2 + 2 * q,
            (0.513, -0.813, 0.512),
            4.1,
        )
        travel = (t - 13.75) * 15.612
        glint = -4.11 + 8.91 * q
    if args.portrait:
        phone_camera(keyshot, n)
    trav.location = (glint, 1.737, 3.479)
    lookat(trav, (glint * 0.686, 0, 0.391), 0.12)
    texture.inputs[1].default_value = (0.083, 2.31, 1)
    plane.location.x = -travel
    pan.location.x = -travel


def key_motion(n):
    # The tracking shots use the wheel pivots, road and scenery to expose
    # their true sub-frame motion to Cycles. Keep the overhead cuts precise.
    is_gate = shot(n) in first
    scene.render.motion_blur_shutter = 0.31 if is_gate else 0.699
    for f in (n - 1, n, n + 1):
        at = f if 0 <= f < duration * fps and shot(f) == shot(n) else n
        setup(at)
        for o in (pan, plane, cam, trav):
            o.keyframe_insert(data_path="location", frame=f)
        for o in (cam, trav):
            o.keyframe_insert(data_path="rotation_euler", frame=f)
        cam.data.keyframe_insert(data_path="lens", frame=f)
        for root, pivots, _ in cars.values():
            root.keyframe_insert(data_path="location", frame=f)
            for hub in pivots:
                hub.keyframe_insert(data_path="rotation_euler", frame=f)
    scene.frame_set(n)
    setup(n)
    bpy.context.view_layer.update()


if __name__ == "__main__":
    numbers = []
    for part in args.frames.split(","):
        if ":" in part:
            numbers.extend(range(*(int(j) for j in part.split(":"))))
        else:
            numbers.append(int(part))
    for n in sorted(set(held_frame(data, i) for i in numbers)):
        path = args.out / f"{n:04}.png"
        if args.skip and path.exists():
            continue
        key_motion(n)
        scene.render.filepath = str(path.resolve())
        bpy.ops.render.render(write_still=True)
        print("Frame", n, shot(n), flush=True)
