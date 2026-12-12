"""Gapframe original single seater. All lengths in metres, forward +X.
Render with Blender's Python package. The neutral body uses red as an editable paint channel. Three optional 2026
launch liveries use projected lettering and geometry on the same chassis.
No photographs, drivers, timing feeds or third-party models are required.
"""

import argparse
import os
from math import cos, pi, sin
from pathlib import Path
import bpy
from mathutils import Vector, Quaternion

ap = argparse.ArgumentParser()
ap.add_argument("--angle", default="top,hero,side")
ap.add_argument("--out", type=Path, default=Path("renders"))
ap.add_argument("--width", type=int, default=1360)
ap.add_argument("--samples", type=int, default=12)
ap.add_argument("--format", choices=["WEBP", "PNG"], default="PNG")
ap.add_argument("--save", action="store_true")
ap.add_argument("--livery", choices=["neutral", "sf26", "mcl40", "w17"], default="neutral")
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def make(name, color, rough=0.3, metal=0.0, coat=0.0, emit=0):
    m = bpy.data.materials.new(name)
    if not m.use_nodes:
        m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.13
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*color, 1)
    return m


paint = make("Livery / editable", (0.68, 0.001, 0.001), 0.305, 0.20, 0.30)
shade = make("Livery / secondary", (0.26, 0.0005, 0.001), 0.2, 0.54, 0.32)
foil = make("Pearl", (0.68, 0.706, 0.78), 0.22, 0.55, 0.15)
chalk = make("White graphics", (0.92, 0.94, 0.98), 0.28, 0.15, 0.18)
rubber = make("Soft slick", (0.012, 0.014, 0.017), 0.46, 0.03, 0.04)
tread = make("Pressed rubber", (0.019, 0.021, 0.025), 0.42, 0.05, 0.02)
sidewall = make("Embossed rubber", (0.026, 0.028, 0.032), 0.38, 0.03)
carbon = make("Satin carbon", (0.012, 0.015, 0.021), 0.30, 0.37, 0.1)
clear = make("Glazed carbon", (0.018, 0.022, 0.03), 0.215, 0.65, 0.25)
vent = make("Cavity", (0.001, 0.0015, 0.002), 0.75, 0.06)
steel = make("Titanium", (0.148, 0.163, 0.2), 0.225, 0.84, 0.21)
fin = make("Satin aluminium", (0.058, 0.068, 0.085), 0.36, 0.74, 0.13)
glass = make("Visor", (0.012, 0.048, 0.095), 0.10, 0.78, 0.46)
shine = make("Visor tint", (0.36, 0.55, 0.75), 0.175, 0.52, 0.3)
lit = make("Signal", (0.98, 0.032, 0.008), 0.16, 0.22, 0.3, 0.8)


style = args.livery
italia = style == "sf26"
papaya = style == "mcl40"
silver = style == "w17"
custom = italia or papaya or silver
teal = make("Turquoise", (0.003, 0.53, 0.474), 0.28, 0.32, 0.26)
alloy = make("Brushed silver", (0.653, 0.669, 0.70), 0.31, 0.57, 0.24)
scarlet = make("Rosso", (0.56, 0.004, 0.008), 0.28, 0.21, 0.34)
orange = make("Papaya", (0.95, 0.232, 0.002), 0.26, 0.14, 0.29)
sun = make("Yellow", (0.97, 0.625, 0.002), 0.29, 0.19)
blue = make("Blue enamel", (0.003, 0.067, 0.32), 0.32, 0.22)
graphite = make("Anthracite", (0.018, 0.019, 0.022), 0.29, 0.32, 0.21)
pureblack = make("Gloss black", (0.005, 0.006, 0.009), 0.235, 0.23, 0.21)
if custom:
    paint = scarlet if italia else orange if papaya else alloy
    shade = scarlet if italia else graphite if papaya else pureblack


def panel_paint(name, light, dark, variant):
    # Evaluate the boundary in chassis coordinates. Adjacent panels share the
    # same surface colour even around steep bends, fins and intake edges.
    m = light.copy()
    m.name = name
    tree = m.node_tree
    n = tree.nodes

    def connection(pin, source):
        if isinstance(source, (int, float)):
            pin.default_value = source
        else:
            tree.links.new(source, pin)

    def math_node(operation, a, b=0):
        calc = n.new("ShaderNodeMath")
        calc.operation = operation
        connection(calc.inputs[0], a)
        connection(calc.inputs[1], b)
        return calc.outputs[0]

    geom = n.new("ShaderNodeNewGeometry")
    xyz = n.new("ShaderNodeSeparateXYZ")
    connection(xyz.inputs[0], geom.outputs["Position"])
    x = xyz.outputs[0]
    y = math_node("ABSOLUTE", xyz.outputs[1])
    z = xyz.outputs[2]

    def mul(a, b):
        return math_node("MULTIPLY", a, b)

    def add(a, b):
        return math_node("ADD", a, b)

    def edge(a, b):
        return math_node("LESS_THAN", a, b)

    if variant == "scarlet":
        rear = add(-1.535, add(mul(y, 1.29), mul(add(1, mul(z, -1)), 0.882)))
        head = add(0.957, mul(y, -0.427))
        bound = math_node("MINIMUM", math_node("SUBTRACT", x, rear), math_node("SUBTRACT", head, x))
        height = math_node(
            "MINIMUM", math_node("SUBTRACT", z, 0.49), math_node("SUBTRACT", 0.391, y)
        )
        signed = math_node("MINIMUM", bound, height)
        mask = add(
            edge(signed, 0), mul(edge(signed, 0.041), math_node("GREATER_THAN", signed, 0.026))
        )
    elif variant == "orange":
        # Black slash on the dorsal fin over the papaya tail.
        mask = edge(add(x, mul(z, 0.96)), -0.504)
    elif variant == "silver":
        mask = edge(x, 0.42)
    elif variant == "undercut":
        mask = edge(z, add(0.313, mul(x, -0.064)))
    mix = n.new("ShaderNodeMixRGB")
    connection(mix.inputs[0], mask)
    mix.inputs[1].default_value = light.diffuse_color
    mix.inputs[2].default_value = dark.diffuse_color
    connection(n["Principled BSDF"].inputs["Base Color"], mix.outputs["Color"])
    return m


if custom:
    dorsal = (
        panel_paint("Scuderia / collar", chalk, scarlet, "scarlet")
        if italia
        else panel_paint("Woking / slash", graphite, orange, "orange") if papaya else pureblack
    )
    chassis = (
        dorsal
        if italia
        else (
            panel_paint("Woking / undercut", orange, graphite, "undercut")
            if papaya
            else panel_paint("Brackley / cockpit", alloy, pureblack, "silver")
        )
    )


def put(ob, mat, smooth=False, bevel=0.0, sub=0):
    if custom:
        key = ob.name.split(".")[0]
        if key in {"Nose crown", "GF mark", "Wing contrast", "Wing glyph"}:
            ob.hide_render = True
            ob.hide_viewport = True
        if key in ("Forward plane", "Main rear foil", "Rear endplate", "Front wing cap"):
            mat = carbon
            if papaya:
                if (
                    key in ("Main rear foil", "Rear endplate", "Front wing cap")
                    or ob.name == "Forward plane.001"
                ):
                    mat = orange
        if key in ("Spine", "Blade"):
            mat = dorsal
        if key == "Monocoque":
            mat = chassis
        if key == "Upper sidepod":
            mat = scarlet if italia else graphite if papaya else pureblack
        if key == "TV camera":
            mat = carbon if italia else sun
        if key == "Side mirror":
            mat = teal if silver else paint
        if key == "Helmet band":
            mat = teal if silver else paint
        if key == "Sidewall arc":
            mat = foil
    if mat is not None:
        ob.data.materials.append(mat)
    if smooth:
        for face in ob.data.polygons:
            face.use_smooth = True
    if sub:
        mod = ob.modifiers.new("Surface flow", "SUBSURF")
        mod.levels = sub
        mod.render_levels = sub
    if bevel > 0:
        m = ob.modifiers.new("Edge highlights", "BEVEL")
        m.width = bevel
        m.segments = 3
        m.limit_method = "ANGLE"
        m.angle_limit = 0.46
        m.harden_normals = True
        if not smooth:
            n = ob.modifiers.new("Panel normals", "WEIGHTED_NORMAL")
            n.keep_sharp = True
    return ob


def obj(name, vs, fs, mat, smooth=False, bevel=0, sub=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vs, [], fs)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    return put(ob, mat, smooth, bevel, sub)


def box(name, pos, sz, mat, bevel=0.01, rot=(0, 0, 0)):
    x, y, z = [s * 0.5 for s in sz]
    vs = [
        (-x, -y, -z),
        (x, -y, -z),
        (x, y, -z),
        (-x, y, -z),
        (-x, -y, z),
        (x, -y, z),
        (x, y, z),
        (-x, y, z),
    ]
    fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    m = obj(name, vs, fs, mat, bevel=bevel)
    m.location = pos
    m.rotation_euler = rot
    return m


def egg(name, p, s, mat, rot=(0, 0, 0), n=36):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=n // 2, location=p)
    o = bpy.context.object
    o.name = name
    o.scale = s
    o.rotation_euler = rot
    return put(o, mat, True)


def cyl(name, p, r, h, mat, axis="Y", bev=0.004, n=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=p)
    ob = bpy.context.object
    ob.name = name
    ob.rotation_euler = {"Z": (0, 0, 0), "Y": (pi / 2, 0, 0), "X": (0, pi / 2, 0)}[axis]
    return put(ob, mat, True, bev)


def rod(name, a, b, r, mat, ry=1):
    a = Vector(a)
    b = Vector(b)
    o = cyl(name, (a + b) * 0.5, r, (a - b).length, mat, "Z", min(0.003, r * 0.23), 20)
    o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    o.scale.y = ry
    return o


def pipe(name, points, r, mat, closed=False):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 10
    c.bevel_depth = r
    c.bevel_resolution = 4
    c.use_fill_caps = True
    spl = c.splines.new("BEZIER")
    spl.bezier_points.add(len(points) - 1)
    spl.use_cyclic_u = closed
    for b, p in zip(spl.bezier_points, points):
        b.co = p
        b.handle_left_type = "AUTO"
        b.handle_right_type = "AUTO"
    c.materials.append(mat)
    ob = bpy.data.objects.new(name, c)
    scene.collection.objects.link(ob)
    return ob


def loopmesh(name, rings, mat, closed=False, sub=1):
    n = len(rings[0])
    l = len(rings)
    vs = [p for ring in rings for p in ring]
    fs = []
    for i in range(l if closed else l - 1):
        j = (i + 1) % l
        for k in range(n):
            fs.append((i * n + k, i * n + (k + 1) % n, j * n + (k + 1) % n, j * n + k))
    if not closed:
        fs += [tuple(reversed(range(n))), tuple(range((l - 1) * n, l * n))]
    return obj(name, vs, fs, mat, True, sub=sub)


def signpow(num, exp):
    return (1 if num > 0 else -1) * abs(num) ** exp


def skin(name, sections, mat, expo=0.76, sub=2, n=24):
    # station rows are x, center y, width radius, bottom, top and optional cant.
    rings = []
    for x, y, w, low, high, *args in sections:
        taper, cant = (args + [0, 0])[:2]
        zc = (low + high) / 2
        zc2 = (high - low) / 2
        ring = []
        for i in range(n):
            a = i * 2 * pi / n
            c = signpow(cos(a), expo)
            s = signpow(sin(a), expo)
            ring.append((x, y + w * c * (1 + taper * s), zc + zc2 * s + cant * c))
        rings.append(ring)
    return loopmesh(name, rings, mat, sub=sub)


def outline(name, xy, b, t, mat, bevel=0.01, ax="Z"):
    # an extruded plate or endplate
    vs = []
    for z in (b, t):
        for x, y in xy:
            vs.append((x, y, z) if ax == "Z" else (x, z, y))
    n = len(xy)
    fs = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        fs.append((i, j, n + j, n + i))
    area = sum(xy[i][0] * xy[(i + 1) % n][1] - xy[(i + 1) % n][0] * xy[i][1] for i in range(n))
    if (area < 0) != (ax == "Y"):
        fs = [tuple(reversed(f)) for f in fs]
    return obj(name, vs, fs, mat, bevel=bevel)


def ring_y(name, x, y, z, profile, mat, seg=96, sub=0):
    # revolution around lateral axle, profile follows radius/width
    rings = [
        [
            (x + radius * cos(j * 2 * pi / seg), y + offset, z + radius * sin(j * 2 * pi / seg))
            for offset, radius in profile
        ]
        for j in range(seg)
    ]
    return loopmesh(name, rings, mat, True, sub=sub)


def rimstripe(name, x, y, z, r, w, mat, start=0, end=2 * pi):
    n = max(8, int((end - start) * 25))
    vs = []
    for i in range(n + 1):
        a = start + (end - start) * i / n
        for k in (r - w / 2, r + w / 2):
            vs.append((x + k * cos(a), y, z + k * sin(a)))
    return obj(name, vs, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n)], mat)


def wheel(x, y, z, width, side):
    w = width * 0.5
    profile = [
        (-w + 0.021, 0.226),
        (-w - 0.001, 0.238),
        (-w - 0.006, 0.289),
        (-w - 0.003, 0.335),
        (-w + 0.015, 0.354),
        (-w + 0.035, 0.359),
        (-w + 0.074, 0.361),
        (w - 0.074, 0.361),
        (w - 0.035, 0.359),
        (w - 0.015, 0.354),
        (w + 0.003, 0.335),
        (w + 0.006, 0.289),
        (w + 0.001, 0.238),
        (w - 0.021, 0.226),
    ]
    ring_y("Slick tyre", x, y, z, profile, rubber, 112, 2)
    for pos in [-0.31, 0.28]:
        a = pos * w
        ring_y(
            "Fine mould line",
            x,
            y,
            z,
            [(a - 0.0025, 0.36), (a - 0.001, 0.3611), (a + 0.001, 0.3611), (a + 0.0025, 0.36)],
            sidewall,
            96,
        )
    outer = y + side * (w + 0.006)
    for radius, wid in ((0.238, 0.005), (0.247, 0.0025), (0.318, 0.003), (0.335, 0.003)):
        rimstripe("Sidewall rib", x, outer, z, radius, wid, sidewall)
    rimstripe("Compound line", x, outer + side * 0.0003, z, 0.327, 0.0035, foil)
    for a0, a1 in ((0.24, 1.3), (1.7, 2.77), (3.25, 4.34), (4.86, 5.93)):
        rimstripe("Sidewall arc", x, outer + side * 0.0007, z, 0.302, 0.008, paint, a0, a1)
        for j in range(5):
            a = a0 + 0.05 * j
            rimstripe(
                "Tyre marking", x, outer + side * 0.0005, z, 0.282, 0.017, sidewall, a, a + 0.027
            )
    cyl("Wheel barrel", (x, y, z), 0.231, width - 0.028, steel, "Y", 0.009, 96)
    cyl("Disc recess", (x, outer - side * 0.013, z), 0.216, 0.012, vent, "Y", 0.002, 96)
    cyl("Disc cover", (x, outer - side * 0.006, z), 0.197, 0.009, carbon, "Y", 0.003, 84)
    for r, mat in ((0.218, fin), (0.184, steel), (0.148, clear), (0.119, fin), (0.072, steel)):
        rimstripe("Hub line", x, outer + side * 0.001, z, r, 0.0035, mat)
    for j in range(12):
        a = 2 * pi * j / 12
        rimstripe("Brake vent", x, outer + side * 0.002, z, 0.147, 0.04, vent, a, a + 0.13)
        rimstripe("Vent lip", x, outer + side * 0.002, z, 0.15, 0.036, fin, a + 0.13, a + 0.151)
    if papaya:
        for k, colour in enumerate((scarlet, sun, teal, blue)):
            rimstripe(
                "Four-colour rim",
                x,
                outer + side * 0.003,
                z,
                0.195,
                0.038,
                colour,
                pi / 4 + k * pi / 2,
                pi / 4 + (k + 1) * pi / 2,
            )
    cyl("Axle cap", (x, outer + side * 0.006, z), 0.063, 0.022, steel, "Y", 0.005)
    cyl("Axle nut", (x, outer + side * 0.019, z), 0.041, 0.022, foil, "Y", 0.002, 12)
    cyl("Nut bore", (x, outer + side * 0.031, z), 0.019, 0.005, vent, "Y", 0.002)


def build_car():
    # Floor, horseshoe side tunnels, split diffuser and undercuts
    outline(
        "Plank",
        [
            (-2.34, -0.45),
            (-1.50, -0.48),
            (-1.25, -0.8),
            (0.97, -0.82),
            (1.23, -0.57),
            (1.25, 0.57),
            (0.97, 0.82),
            (-1.25, 0.8),
            (-1.5, 0.48),
            (-2.34, 0.45),
        ],
        0.055,
        0.095,
        carbon,
        0.014,
    )
    box("Rear floor", (-2.035, 0, 0.138), (0.79, 0.92, 0.075), carbon, 0.022, (0, 0.18, 0))
    for i in range(-3, 4):
        outline(
            "Diffuser vane",
            [(-2.4, 0.056), (-1.6, 0.07), (-1.6, 0.12), (-2.385, 0.235)],
            i * 0.14 - 0.007,
            i * 0.14 + 0.007,
            clear,
            0.005,
            "Y",
        )
    skin(
        "Tail fairing",
        [
            (-2.12, 0, 0.15, 0.125, 0.4),
            (-1.92, 0, 0.21, 0.095, 0.49),
            (-1.39, 0, 0.22, 0.1, 0.55),
            (-0.67, 0, 0.30, 0.104, 0.665),
        ],
        carbon,
        0.65,
    )
    skin(
        "Monocoque",
        [
            (-1.81, 0, 0.18, 0.14, 0.555),
            (-1.49, 0, 0.26, 0.113, 0.566),
            (-0.79, 0, 0.422, 0.075, 0.635),
            (-0.445, 0, 0.438, 0.058, 0.662),
            (0.28, 0, 0.369, 0.075, 0.626),
            (0.68, 0, 0.311, 0.092, 0.578),
            (1.069, 0, 0.264, 0.132, 0.547),
            (1.485, 0, 0.224, 0.190, 0.511),
            (1.86, 0, 0.183, 0.196, 0.428),
            (2.19, 0, 0.139, 0.196, 0.328),
            (2.52, 0, 0.114, 0.14, 0.252),
            (2.63, 0, 0.082, 0.15, 0.244),
            (2.671, 0, 0.047, 0.155, 0.237),
        ],
        paint,
        0.74,
    )
    # Dark dorsal section and a sweep of pale paint along the nose.
    skin(
        "Nose crown",
        [
            (0.501, 0, 0.118, 0.563, 0.599),
            (0.715, 0, 0.137, 0.545, 0.589),
            (1.05, 0, 0.129, 0.504, 0.562),
            (1.48, 0, 0.074, 0.467, 0.521),
            (1.92, 0, 0.049, 0.367, 0.418),
            (2.42, 0, 0.01, 0.211, 0.27),
        ],
        clear,
        0.83,
    )
    # Distinct three-stroke mark on the nose, ahead of the front axle.
    for j in range(3):
        x = 1.325 + j * 0.087
        box(
            "GF mark",
            (x, 0.0, 0.551 - (x - 1.325) * 0.15),
            (0.046, 0.164 - 0.023 * j, 0.011),
            chalk,
            0.003,
            (0, 0.172, -0.19),
        )
    skin(
        "Spine",
        [
            (-2.03, 0, 0.069, 0.372, 0.571),
            (-1.87, 0, 0.107, 0.356, 0.588),
            (-1.60, 0, 0.17, 0.32, 0.632),
            (-1.36, 0, 0.219, 0.288, 0.704),
            (-1.06, 0, 0.295, 0.266, 0.834),
            (-0.779, 0, 0.292, 0.307, 0.952),
            (-0.553, 0, 0.29, 0.334, 1.026),
            (-0.405, 0, 0.207, 0.482, 1.05),
            (-0.351, 0, 0.147, 0.624, 1.007),
        ],
        paint,
        0.89,
    )
    outline(
        "Blade",
        [(-1.833, 0.552), (-0.517, 0.86), (-0.433, 1.022), (-0.693, 1.007), (-1.72, 0.795)],
        -0.018,
        0.018,
        shade,
        0.009,
        "Y",
    )
    pipe(
        "Fin pinstripe",
        [(-1.723, 0, 0.795), (-1.63, 0, 0.816), (-0.92, 0, 0.957), (-0.694, 0, 1.007)],
        0.009,
        shade,
    )
    egg("Intake lip", (-0.343, 0, 0.931), (0.091, 0.174, 0.112), clear)
    egg("Roll hoop", (-0.312, 0, 0.933), (0.079, 0.142, 0.086), foil)
    egg("Air intake", (-0.286, 0, 0.933), (0.072, 0.13, 0.073), vent)
    pipe(
        "Intake splitter",
        [(-0.216, 0, 0.862), (-0.214, 0, 0.935), (-0.218, 0, 0.993)],
        0.009,
        steel,
    )
    box("Camera foot", (-0.43, 0, 1.064), (0.112, 0.058, 0.10), carbon, 0.014)
    box("TV camera", (-0.427, 0, 1.117), (0.089, 0.294, 0.063), paint, 0.016)
    box("Camera aperture", (-0.382, 0, 1.118), (0.006, 0.196, 0.042), vent, 0.002)
    cyl("Exhaust cover", (-2.032, 0, 0.521), 0.086, 0.286, steel, "X", 0.009)
    cyl("Exhaust", (-2.173, 0, 0.521), 0.069, 0.03, vent, "X", 0.008)
    box("Rear light", (-2.371, 0, 0.328), (0.044, 0.117, 0.154), carbon, 0.009)
    for k in range(4):
        box("Tail LED", (-2.398, 0, 0.276 + 0.035 * k), (0.019, 0.098, 0.018), lit, 0.003)
    # Cockpit surround, wraparound shield and the driver's helmet.
    egg("Cockpit rim", (0.109, 0, 0.569), (0.575, 0.329, 0.107), clear, n=64)
    egg("Recess", (0.1, 0, 0.637), (0.465, 0.242, 0.045), vent, n=60)
    egg("Headrest", (-0.216, 0, 0.626), (0.184, 0.267, 0.167), carbon)
    egg("Suit", (-0.011, 0, 0.671), (0.17, 0.222, 0.06), shade)
    pipe(
        "Cockpit coaming",
        [
            (
                0.105 + 0.429 * cos(a * pi / 8),
                0.229 * sin(a * pi / 8),
                0.679 - 0.022 * cos(a * pi / 8),
            )
            for a in range(16)
        ],
        0.014,
        steel,
        True,
    )
    for hand in [-1, 1]:
        pipe(
            "Sleeve",
            [(0, 0.183 * hand, 0.677), (0.16, 0.166 * hand, 0.683), (0.267, 0.118 * hand, 0.712)],
            0.037,
            carbon,
        )
        egg("Glove", (0.274, 0.128 * hand, 0.71), (0.043, 0.039, 0.043), shade)
    box("Wheel", (0.277, 0, 0.71), (0.045, 0.237, 0.111), clear, 0.017, (0, 0.23, 0))
    box("Display", (0.251, 0, 0.721), (0.007, 0.158, 0.063), glass, 0.002, (0, 0.23, 0))
    for light in range(5):
        egg("Display light", (0.249, 0.02 * (light - 2), 0.755), (0.005, 0.005, 0.004), lit, n=12)
    egg("Helmet", (-0.064, 0, 0.832), (0.181, 0.141, 0.163), chalk, n=56)
    egg("Helmet band", (-0.068, 0, 0.852), (0.187, 0.147, 0.125), paint, n=48)
    egg("Visor", (-0.015, 0, 0.845), (0.151, 0.153, 0.083), glass, n=52)
    egg("Helmet top", (-0.084, 0, 0.930), (0.127, 0.105, 0.073), clear, n=40)
    pipe(
        "Helmet stripe",
        [(-0.181, 0, 0.98), (-0.109, 0, 1.005), (-0.035, 0, 1), (0.018, 0, 0.97)],
        0.014,
        paint,
    )
    pipe(
        "Halo",
        [
            (-0.245, -0.253, 0.683),
            (-0.197, -0.318, 0.823),
            (-0.116, -0.303, 0.932),
            (0.147, -0.274, 0.948),
            (0.399, -0.169, 0.914),
            (0.514, 0, 0.882),
            (0.399, 0.169, 0.914),
            (0.147, 0.274, 0.948),
            (-0.116, 0.303, 0.932),
            (-0.197, 0.318, 0.823),
            (-0.245, 0.253, 0.683),
        ],
        0.033,
        clear,
    )
    pipe(
        "Halo front pillar",
        [(0.518, 0, 0.882), (0.561, 0, 0.841), (0.592, 0, 0.697), (0.63, 0, 0.605)],
        0.024,
        carbon,
    )
    for s in [-1, 1]:
        pipe(
            "Halo paint",
            [
                (-0.17, s * 0.324, 0.835),
                (-0.1, s * 0.321, 0.953),
                (0.144, s * 0.29, 0.971),
                (0.39, s * 0.185, 0.939),
                (0.479, s * 0.1, 0.92),
            ],
            0.008,
            teal if silver else carbon if custom else paint,
        )
        pipe(
            "Visor reflection",
            [(0.12, s * 0.032, 0.872), (0.1, s * 0.087, 0.876), (0.017, s * 0.143, 0.871)],
            0.004,
            shine,
        )
        # Ground-effect bodywork and narrow tail
        skin(
            "Upper sidepod",
            [
                (x, s * y, w, b, t, h, cant * s)
                for x, y, w, b, t, h, cant in [
                    (-1.517, 0.211, 0.107, 0.12, 0.274, 0.04, -0.037),
                    (-1.316, 0.249, 0.173, 0.117, 0.351, 0.16, -0.057),
                    (-1.089, 0.344, 0.233, 0.11, 0.399, 0.18, -0.087),
                    (-0.78, 0.393, 0.282, 0.112, 0.453, 0.22, -0.098),
                    (-0.402, 0.461, 0.325, 0.147, 0.538, 0.18, -0.067),
                    (-0.055, 0.477, 0.344, 0.195, 0.611, 0.065, -0.044),
                    (0.253, 0.494, 0.342, 0.258, 0.644, 0.072, -0.041),
                    (0.485, 0.496, 0.325, 0.286, 0.61, 0.029, -0.02),
                    (0.596, 0.473, 0.3, 0.323, 0.585, 0.01, -0.021),
                    (0.662, 0.449, 0.23, 0.326, 0.563, 0.07, -0.008),
                ]
            ],
            paint,
            0.62,
        )
        # Forward side intake lip
        egg(
            "Side intake rim",
            (0.635, s * 0.540, 0.421),
            (0.089, 0.2, 0.116),
            clear,
            (0, 0.134, -0.13 * s),
        )
        egg(
            "Side intake mouth",
            (0.673, s * 0.54, 0.419),
            (0.067, 0.182, 0.094),
            vent,
            (0, 0.134, -0.13 * s),
        )
        box(
            "Intake wing",
            (0.569, s * 0.581, 0.577),
            (0.137, 0.42, 0.017),
            carbon,
            0.006,
            (0, -0.027, -0.046 * s),
        )
        rod("Undercut brace", (0.67, s * 0.38, 0.316), (0.632, s * 0.688, 0.326), 0.011, foil)
        outline(
            "Floor edge",
            [
                (x, s * y)
                for x, y in [
                    (-1.42, 0.46),
                    (-1.345, 0.84),
                    (-0.339, 0.891),
                    (0.462, 0.887),
                    (0.968, 0.937),
                    (1.163, 0.787),
                    (0.875, 0.425),
                ]
            ],
            0.072,
            0.104,
            clear,
            0.011,
        )
        pipe(
            "Floor lip",
            [
                (-1.354, s * 0.844, 0.125),
                (-0.806, s * 0.888, 0.108),
                (0.04, s * 0.905, 0.129),
                (0.596, s * 0.861, 0.106),
                (0.96, s * 0.923, 0.145),
            ],
            0.014,
            steel,
        )
        for k in range(3):
            y = 0.588 + k * 0.109
            outline(
                "Floor strake",
                [
                    (0.42, 0.10),
                    (0.85, 0.101),
                    (1.091, 0.118),
                    (0.89, 0.302 - k * 0.039),
                    (0.661, 0.215 - k * 0.025),
                ],
                s * y - 0.012,
                s * y + 0.012,
                carbon,
                0.007,
                "Y",
            )
        # Mirror spars
        pipe(
            "Wing mirror stalk",
            [
                (0.48, s * 0.304, 0.522),
                (0.497, s * 0.429, 0.629),
                (0.445, s * 0.682, 0.636),
                (0.412, s * 0.746, 0.665),
            ],
            0.014,
            clear,
        )
        box(
            "Side mirror",
            (0.397, s * 0.71, 0.689),
            (0.096, 0.223, 0.078),
            paint,
            0.022,
            (0, 0, 0.095 * s),
        )
        box(
            "Mirror glass",
            (0.349, s * 0.708, 0.692),
            (0.008, 0.194, 0.057),
            steel,
            0.002,
            (0, 0, 0.095 * s),
        )
        # Front and rear wheels, suspension, brake ducts and vertical aero devices
        for x, xc, y, w in [(1.636, 1.636, 0.853, 0.328), (-1.798, -1.798, 0.817, 0.391)]:
            rear = x < 0
            wheel(x, s * y, 0.363, w, s)
            inner = y - w * 0.5
            cyl("Axle", (x, s * (inner - 0.05), 0.363), 0.084, 0.18, steel)
            cyl("Brake drum", (x, s * (inner - 0.051), 0.363), 0.217, 0.103, carbon)
            box(
                "Brake inlet",
                (x + 0.141, s * (inner - 0.069), 0.376),
                (0.18, 0.105, 0.15),
                clear,
                0.029,
            )
            box(
                "Duct cavity",
                (x + 0.235, s * (inner - 0.069), 0.37),
                (0.01, 0.076, 0.104),
                vent,
                0.004,
            )
            for h in [0.217, 0.421]:
                top = h > 0.3
                pivot = (x + (0.03 if top else -0.012), s * (inner - 0.021), h)
                for bias in [-1, 1]:
                    source = (
                        x + bias * (0.282 if rear else 0.415),
                        s * (0.125 if rear else 0.111),
                        h
                        + (0.009 if top else 0.027)
                        - (0.064 if (bias > 0 and not rear and top) else 0),
                    )
                    rod("Wishbone", pivot, source, 0.023, carbon, 0.58)
                    rod(
                        "Wishbone highlight",
                        Vector(pivot) + Vector((0.0, 0, 0.011)),
                        Vector(source) + Vector((0.0, 0, 0.011)),
                        0.007,
                        fin,
                    )
            rod(
                "Push rod",
                (x + 0.04, s * (inner - 0.038), 0.228),
                (x + (0.269 if rear else -0.365), s * 0.144, 0.496),
                0.018,
                steel,
            )
            rod(
                "Toe link",
                (x - 0.121, s * (inner - 0.026), 0.368),
                (x - 0.183, s * 0.154, 0.321),
                0.02,
                carbon,
                0.61,
            )
            if not rear:
                outline(
                    "Tire deflector",
                    [
                        (1.263, 0.399),
                        (1.333, 0.596),
                        (1.555, 0.756),
                        (1.536, 0.777),
                        (1.294, 0.64),
                        (1.226, 0.386),
                    ],
                    s * (inner - 0.015) - 0.017,
                    s * (inner - 0.015) + 0.017,
                    clear,
                    0.006,
                    "Y",
                )

    # Front and rear multi-element wings
    def blade(name, profile, mat):
        # spanwise rows (y,x-leading,chord,z-leading,rise,thickness)
        rings = []
        for y, x, d, z, r, t in profile:
            rings.append(
                [
                    (x - u * d, y, z + u * r + f * t)
                    for u, f in (
                        (0, 0),
                        (0.032, 0.37),
                        (0.21, 0.63),
                        (0.6, 0.41),
                        (0.983, 0.16),
                        (1, 0.0),
                        (0.972, -0.21),
                        (0.52, -0.49),
                        (0.156, -0.445),
                        (0.036, -0.27),
                    )
                ]
            )
        return loopmesh(name, rings, mat, sub=2)

    for j in range(4):
        profile = []
        for y in [
            -0.997,
            -0.978,
            -0.881,
            -0.716,
            -0.39,
            -0.153,
            0,
            0.153,
            0.39,
            0.716,
            0.881,
            0.978,
            0.997,
        ]:
            k = abs(y)
            profile.append(
                (
                    y,
                    2.783 - 0.124 * j - 0.222 * k * k - 0.081 * k,
                    0.191 - j * 0.018,
                    0.089 + 0.041 * j + 0.04 * k + 0.045 * j * (1 - k) * k,
                    0.014 + 0.031 * (1 - k),
                    0.026 - 0.003 * j,
                )
            )
        blade("Forward plane", profile, [carbon, paint, clear, paint][j])
    for s in [-1, 1]:
        outline(
            "Front wing cap",
            [
                (1.961, 0.109),
                (2.459, 0.103),
                (2.513, 0.159),
                (2.423, 0.272),
                (2.113, 0.343),
                (1.944, 0.245),
            ],
            s * 0.987 - 0.014,
            s * 0.987 + 0.014,
            paint,
            0.009,
            "Y",
        )
        pipe(
            "Wing sill",
            [(1.956, s * 0.979, 0.136), (2.12, s * 0.998, 0.12), (2.501, s * 0.986, 0.135)],
            0.014,
            clear,
        )
        rod("Nose mount", (2.475, s * 0.079, 0.227), (2.563, s * 0.091, 0.104), 0.018, carbon)
        for ypos in (0.373, 0.67):
            for xpos in (2.322, 2.412):
                rod(
                    "Wing joiner",
                    (xpos, s * ypos, 0.121),
                    (xpos - 0.017, s * ypos, 0.247),
                    0.009,
                    foil,
                )
        pipe(
            "Swan-neck pylon",
            [
                (-1.906, s * 0.096, 0.427),
                (-2.164, s * 0.122, 0.71),
                (-2.243, s * 0.11, 0.869),
                (-2.357, s * 0.109, 0.888),
            ],
            0.033,
            clear,
        )
        outline(
            "Rear endplate",
            [
                (-2.556, 0.669),
                (-2.556, 0.973),
                (-2.469, 1.025),
                (-2.11, 0.946),
                (-2.075, 0.744),
                (-2.201, 0.573),
                (-2.394, 0.517),
            ],
            s * 0.557 - 0.018,
            s * 0.557 + 0.018,
            paint,
            0.012,
            "Y",
        )
        outline(
            "Wing contrast",
            [(-2.553, 0.682), (-2.555, 0.952), (-2.44, 0.964), (-2.212, 0.609), (-2.388, 0.546)],
            s * 0.578 - 0.003,
            s * 0.578 + 0.003,
            clear,
            0.002,
            "Y",
        )
        for j in range(3):
            box(
                "Wing glyph",
                (-2.36 - 0.042 * j, s * 0.583, 0.816 + 0.029 * j),
                (0.023, 0.012, 0.169 - 0.042 * j),
                chalk,
                0.002,
                (0, -0.329, 0),
            )
    for j in range(2):
        profile = [
            (
                y,
                -2.081 - 0.234 * j,
                0.307 - 0.09 * j,
                0.752 + j * 0.11 + 0.15 * y * y,
                0.123 - 0.018 * j,
                0.053 - 0.016 * j,
            )
            for y in (-0.559, -0.554, -0.434, -0.205, 0, 0.205, 0.434, 0.554, 0.559)
        ]
        blade("Main rear foil", profile, [clear, paint][j])
    for j in range(2):
        blade(
            "Beam wing",
            [
                (y, -2.127 - 0.14 * j, 0.176, 0.32 + 0.083 * j + 0.29 * y * y, 0.067, 0.023)
                for y in (-0.535, -0.519, 0, 0.519, 0.535)
            ],
            clear,
        )
    box("Wing actuator", (-2.285, 0, 0.913), (0.281, 0.06, 0.042), steel, 0.014, (0, 0.293, 0))
    box("Antenna plinth", (0.836, 0, 0.585), (0.066, 0.05, 0.035), steel, 0.008)
    rod("Aerial", (0.836, 0, 0.585), (0.787, 0, 0.777), 0.006, clear)


def light(label, loc, power, rgb, width, height, aim=(0, 0, 0.15), roll=0):
    d = bpy.data.lights.new(label, "AREA")
    d.energy = power
    d.shape = "RECTANGLE"
    d.size = width
    d.size_y = height
    d.color = rgb
    ob = bpy.data.objects.new(label, d)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (
        (Vector(aim) - ob.location).to_track_quat("-Z", "Y") @ Quaternion((0, 0, 1), roll)
    ).to_euler()
    return ob


def graphics():
    # Project the vinyl graphics onto evaluated body surfaces.
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()

    def project(o, axis, sgn, point, height):
        x, t = point
        start = Vector((x, t, 3) if axis == "Z" else (x, sgn * 3, t))
        vec = Vector((0, 0, -1) if axis == "Z" else (0, -sgn, 0))
        hit, pos, n, idx = o.ray_cast(start, vec)
        if hit:
            return tuple(pos - vec * height)
        return None

    def strip(o, mat, axis, sign, A, B, steps=36, cross=8, h=0.002):
        xs = []
        for i in range(steps + 1):
            v = i / steps
            a, b = A(v), B(v)
            for j in range(cross + 1):
                u = j / cross
                xs.append(
                    project(
                        o, axis, sign, (a[0] * (1 - u) + b[0] * u, a[1] * (1 - u) + b[1] * u), h
                    )
                )
        vs = []
        fs = []
        ids = {}
        for k, p in enumerate(xs):
            if p:
                ids[k] = len(vs)
                vs.append(p)
        for i in range(steps):
            for j in range(cross):
                a = i * (cross + 1) + j
                corners = [a, a + 1, a + cross + 2, a + cross + 1]
                if all(k in ids for k in corners):
                    fs.append(tuple(ids[k] for k in corners))
        if fs:
            obj("Contour inlay", vs, fs, mat, True)

    if custom:
        launch_design(graph, strip)
        return
    spine = bpy.data.objects["Spine"].evaluated_get(graph)
    cone = bpy.data.objects["Monocoque"].evaluated_get(graph)
    for side in [-1, 1]:
        panel = bpy.data.objects[
            "Upper sidepod" if side < 0 else "Upper sidepod.001"
        ].evaluated_get(graph)

        def sideBand(mat, v0, v1, taper=0.0, h=0.002):
            def edge(t, v):
                x = -1.34 + 1.967 * t
                return (
                    x,
                    0.15
                    + 0.196 * t
                    + 0.055 * sin(t * pi * 1.45)
                    + v * (0.28 + 0.72 * t)
                    + (taper * t * t),
                )

            strip(panel, mat, "Y", side, lambda t: edge(t, v0), lambda t: edge(t, v1), 64, 10, h)

        sideBand(carbon, -0.13, 0.032, 0.038)
        sideBand(foil, 0.042, 0.054, 0.038)
        # cooling vanes, full length projected on the compound curvature
        for j in range(9):
            x = 0.244 - 0.085 * j
            y = 0.531 - 0.005 * j

            def ventEdge(t, shift):
                return (x + shift - 0.091 * t, side * (y - 0.07 + (0.187 - 0.006 * j) * t))

            strip(
                panel,
                carbon,
                "Z",
                side,
                lambda t: ventEdge(t, -0.029),
                lambda t: ventEdge(t, 0.028),
                12,
                4,
                0.0034,
            )
            strip(
                panel,
                steel,
                "Z",
                side,
                lambda t: ventEdge(t, 0.015),
                lambda t: ventEdge(t, 0.025),
                10,
                3,
                0.006,
            )
        # paired stripes sweep from the inlet to the tail
        for a, b, material in [(0, 0.072, clear), (0.083, 0.102, foil)]:

            def edge(t, off):
                x = -1.29 + 1.785 * t
                y = 0.36 + 0.353 * t + 0.115 * sin(pi * t) - off * (1 - t * 0.86)
                return (x, side * y)

            strip(
                panel, material, "Z", side, lambda t: edge(t, a), lambda t: edge(t, b), 48, 7, 0.004
            )
        # stylized mark on sidepod and engine cover
        for j in range(3):
            x0 = 0.214 - j * 0.079

            def sideInlay(t, u):
                return (x0 + u + 0.081 * t, 0.394 + j * 0.009 + t * (0.118 - j * 0.023))

            strip(
                panel,
                clear,
                "Y",
                side,
                lambda t: sideInlay(t, 0),
                lambda t: sideInlay(t, 0.052),
                14,
                4,
                0.008,
            )
        for j in range(3):
            x0 = -0.74 - j * 0.09

            def logoEdge(t, u):
                return (x0 + u + 0.096 * t, 0.585 + 0.012 * j + t * (0.201 - 0.041 * j))

            strip(
                spine,
                clear,
                "Y",
                side,
                lambda t: logoEdge(t, 0),
                lambda t: logoEdge(t, 0.063),
                17,
                8,
                0.005,
            )
        for k, mat in [(0, carbon), (0.03, foil)]:

            def noseEdge(t, v):
                return (0.756 + t * 1.68, side * (0.186 - 0.124 * t - (v + k) * (1 - t * 0.66)))

            strip(
                cone,
                mat,
                "Z",
                side,
                lambda t: noseEdge(t, 0),
                lambda t: noseEdge(t, 0.013 if k else 0.025),
                45,
                4,
                0.007,
            )

        def crown(t, v):
            return (-1.67 + t * 1.245, side * (0.07 + 0.042 * t + v * (0.46 + 0.64 * t)))

        strip(
            spine, clear, "Z", side, lambda t: crown(t, 0), lambda t: crown(t, 0.037), 42, 5, 0.004
        )
        strip(
            spine,
            foil,
            "Z",
            side,
            lambda t: crown(t, 0.04),
            lambda t: crown(t, 0.051),
            42,
            3,
            0.005,
        )
        # Drilled, dark accent at the side of the engine cover
        for i in range(4):
            x = -1.47 + i * 0.075

            def detail(t, u):
                return (x + t * 0.039 + u, 0.461 + t * 0.097)

            strip(
                spine,
                carbon,
                "Y",
                side,
                lambda t: detail(t, 0),
                lambda t: detail(t, 0.044),
                8,
                4,
                0.006,
            )


# Launch-livery studies. Project badges and type onto the evaluated panels,
# so they follow their host surface in all three camera angles.
def launch_design(graph, strip):
    from mathutils.bvhtree import BVHTree

    def mesh_for(o):
        return BVHTree.FromObject(o, graph)

    body = {
        o.name: mesh_for(o)
        for o in list(scene.objects)
        if o.type == "MESH"
        and o.name.split(".")[0]
        in [
            "Upper sidepod",
            "Monocoque",
            "Spine",
            "Blade",
            "Forward plane",
            "Rear endplate",
            "Main rear foil",
            "Front wing cap",
        ]
    }

    class Panel:
        def __init__(self, name):
            self.tree = body[name]

        def ray_cast(self, point, direction):
            pos, normal, index, dist = self.tree.ray_cast(point, direction)
            return pos is not None, pos, normal, index

    spine = Panel("Spine")
    cone = Panel("Monocoque")
    finplate = Panel("Blade")
    wing = Panel("Main rear foil")
    nosefoil = Panel("Forward plane")
    cache = {}

    def add(host, axis, sgn, coords, faces, material, height, name):
        projected = []
        lookup = {}
        keep = []
        for i, (x, y) in enumerate(coords):
            start = Vector((x, y, 3) if axis == "Z" else (x, sgn * 3, y))
            direction = Vector((0, 0, -1) if axis == "Z" else (0, -sgn, 0))
            hit, pos, normal, _ = host.ray_cast(start, direction)
            if hit:
                lookup[i] = len(projected)
                projected.append(pos - direction * height)
        for face in faces:
            if all(i in lookup for i in face):
                keep.append(tuple(lookup[i] for i in face))
        if keep:
            obj(name, projected, keep, material, True)

    def word(text):
        if text in cache:
            return cache[text]
        font = bpy.data.curves.new("Letterforms", "FONT")
        font.body = text
        font.size = 1
        font.offset = 0.011
        font.align_x = "CENTER"
        font.align_y = "CENTER"
        font.resolution_u = 4
        ref = bpy.data.objects.new("Letterforms", font)
        scene.collection.objects.link(ref)
        bpy.context.view_layer.update()
        temp = ref.evaluated_get(graph)
        geo = temp.to_mesh()
        vs = [tuple(v.co) for v in geo.vertices]
        fs = [tuple(p.vertices) for p in geo.polygons]
        temp.to_mesh_clear()
        bpy.data.objects.remove(ref, do_unlink=True)
        bpy.data.curves.remove(font)
        x0, x1 = min(v[0] for v in vs), max(v[0] for v in vs)
        y0, y1 = min(v[1] for v in vs), max(v[1] for v in vs)
        uv = [((v[0] - x0) / (x1 - x0) - 0.5, (v[1] - y0) / (y1 - y0) - 0.5) for v in vs]
        cache[text] = uv, fs
        return uv, fs

    def lettering(
        host, axis, s, text, x, y, w, h, material=chalk, angle=0, slant=0.08, offset=0.019
    ):
        uv, faces = word(text)

        def uvmap(u, v):
            a = (u * w + v * h * slant) * (-s if axis == "Y" else 1)
            b = v * h
            return x + a * cos(angle) - b * sin(angle), y + a * sin(angle) + b * cos(angle)

        add(host, axis, s, [uvmap(a, b) for a, b in uv], faces, material, offset, text)

    def spot(host, axis, s, x, y, rx, ry, mat, h=0.013, n=36):
        coords = [(x, y)] + [
            (x + rx * cos(2 * pi * i / n), y + ry * sin(2 * pi * i / n)) for i in range(n)
        ]
        faces = [(0, i + 1, (i + 1) % n + 1) for i in range(n)]
        add(host, axis, s, coords, faces, mat, h, "Roundel")

    def badge(host, axis, s, x, y, rx, ry):
        spot(host, axis, s, x, y, rx * 1.08, ry * 1.08, foil)
        spot(host, axis, s, x, y, rx, ry, blue, 0.016)
        lettering(
            host,
            axis,
            s,
            "hp",
            x,
            y,
            rx * 1.45,
            ry * 1.65,
            chalk,
            -pi / 2 if axis == "Z" else 0,
            0.27,
            0.023,
        )

    def shell(host, axis, s, x, y, r):
        spot(host, axis, s, x, y, r * 1.09, r * 1.04, chalk, 0.010)
        spot(host, axis, s, x, y, r * 1.03, r, scarlet, 0.012)
        for i in range(7):
            a = 0.14 + i * 0.414

            def ray(t, d):
                ang = a + 0.383 * d
                return x + cos(ang) * r * 0.951 * t, y + (-0.61 + sin(ang) * 1.49 * t) * r

            strip(host, sun, axis, s, lambda t: ray(t, 0), lambda t: ray(t, 1), 9, 3, 0.017)
        strip(
            host,
            sun,
            axis,
            s,
            lambda t: (x + (t - 0.5) * r * 1.22, y - 0.74 * r),
            lambda t: (x + (t - 0.5) * r * 1.28, y - 0.48 * r),
            9,
            3,
            0.018,
        )

    def star(host, axis, s, x, y, r, mat=foil):
        for k in range(3):
            a = 2 * pi * k / 3 + pi / 2

            def edge(t, side):
                return (
                    x + r * (t * cos(a) - side * 0.175 * (1 - t) * sin(a)),
                    y + r * (t * sin(a) + side * 0.175 * (1 - t) * cos(a)),
                )

            strip(host, mat, axis, s, lambda t: edge(t, -1), lambda t: edge(t, 1), 6, 2, 0.015)

    def sideword(host, text, x, y, w, h, ink=chalk, a=0, slant=0.10):
        lettering(host, "Y", s, text, x, y, w, h, ink, a, slant)

    def roofword(host, text, x, y, w, h, ink=chalk, angle=-pi / 2):
        lettering(host, "Z", 1, text, x, y, w, h, ink, angle, 0.09)

    def across(host, x, y, ww, hh, ink, offset=0.006):
        strip(
            host,
            ink,
            "Z",
            1,
            lambda t: (x + (t - 0.5) * ww, y - hh * 0.5),
            lambda t: (x + (t - 0.5) * ww, y + hh * 0.5),
            49,
            17,
            offset,
        )

    def lateral(host, x, y, ww, hh, ink, offset=0.006):
        strip(
            host,
            ink,
            "Y",
            s,
            lambda t: (x + (t - 0.5) * ww, y - hh * 0.5),
            lambda t: (x + (t - 0.5) * ww, y + hh * 0.5),
            49,
            23,
            offset,
        )

    for axle, y in ((1.636, 0.853 + 0.328 / 2), (-1.798, 0.817 + 0.391 / 2)):
        for text, rotation in [("PIRELLI", pi * 0.5), ("P ZERO", -pi * 0.5)]:
            uv, faces = word(text)
            vs = []
            for a, b in uv:
                r = 0.282 + b * 0.0325
                angle = rotation - a * 1.136
                vs.append((axle + r * cos(angle), -y - 0.0077, 0.363 + r * sin(angle)))
            obj("Sidewall type", vs, faces, foil)
    # Nose, cockpit, dorsal strip and horizontal wing planes.
    if italia:
        badge(spine, "Z", 1, -0.834, 0, 0.101, 0.11)
        roofword(cone, "PERONI", 0.724, 0, 0.277, 0.068, carbon)
        roofword(cone, "Bitdefender", 1.088, 0, 0.337, 0.062)
        roofword(cone, "SF", 1.349, 0, 0.272, 0.179)
        shell(cone, "Z", 1, 1.655, 0, 0.119)
        roofword(cone, "IBM", 1.89, 0, 0.187, 0.063)
        roofword(cone, "BingX", 2.012, 0, 0.175, 0.054)
        roofword(cone, "UniCredit", 2.254, 0, 0.171, 0.036)
        across(cone, 2.484, 0, 0.08, 0.058, sun)
        for j in (-1, 1):
            badge(Panel("Main rear foil.001"), "Z", j, -2.417, j * 0.312, 0.081, 0.083)
            badge(Panel("Forward plane.003"), "Z", j, 2.305, j * 0.382, 0.062, 0.065)
            roofword(
                nosefoil, "Ray-Ban", 2.562, 0.552 * j, 0.314, 0.054, chalk, -pi / 2 + 0.334 * j
            )
    elif papaya:
        across(cone, 2.511, 0, 0.368, 0.277, graphite)
        across(spine, -0.581, 0, 0.168, 0.36, teal)
        roofword(cone, "McLaren", 0.8, 0, 0.29, 0.062, carbon)
        roofword(cone, "M", 1.303, 0, 0.215, 0.143, carbon)
        roofword(cone, "DELL", 1.76, 0, 0.227, 0.068, carbon)
        roofword(cone, "DARKTRACE", 1.982, 0, 0.228, 0.039, carbon)
        roofword(cone, "Dropbox", 2.169, 0, 0.148, 0.044, carbon)
        roofword(Panel("Main rear foil.001"), "OKX", -2.403, 0, 0.901, 0.121, carbon)
        for j in [-1, 1]:
            roofword(wing, "The New Money App", -2.216, j * 0.288, 0.432, 0.068, carbon)
            roofword(
                Panel("Forward plane.001"),
                "OneWallet",
                2.434,
                0.589 * j,
                0.367,
                0.056,
                carbon,
                -pi / 2 + 0.346 * j,
            )
    else:
        roofword(cone, "PETRONAS", 0.897, 0, 0.289, 0.069, pureblack)
        roofword(cone, "AMG", 1.32, 0, 0.285, 0.105, pureblack)
        spot(cone, "Z", 1, 1.76, 0, 0.117, 0.113, teal)
        spot(cone, "Z", 1, 1.76, 0, 0.064, 0.064, alloy, 0.017)
        roofword(cone, "INEOS", 2.042, 0, 0.147, 0.041, pureblack)
        roofword(cone, "SAP", 2.224, 0, 0.102, 0.053, pureblack)
        star(cone, "Z", 1, 2.459, 0, 0.068, carbon)
        roofword(Panel("Main rear foil.001"), "PETRONAS", -2.403, 0, 1.009, 0.116)
        for j in [-1, 1]:
            roofword(
                Panel("Forward plane.001"),
                "TeamViewer",
                2.444,
                0.553 * j,
                0.359,
                0.05,
                chalk,
                -pi / 2 + 0.32 * j,
            )
            across(Panel("Main rear foil"), -2.207, j * 0.468, 0.231, 0.028, teal)
            for row in range(3):
                for i in range(4):
                    star(
                        spine,
                        "Z",
                        j,
                        -1.447 + i * 0.17 + 0.037 * row,
                        j * (0.051 + 0.057 * row),
                        0.032,
                    )

    for s in [-1, 1]:

        def which(name):
            return Panel(name if s < 0 else name + ".001")

        pod, tail, front = which("Upper sidepod"), which("Rear endplate"), which("Front wing cap")
        if italia:
            # Rounded white airbox and the extra fine white boundary around it.
            badge(spine, "Y", s, -0.661, 0.786, 0.166, 0.152)
            sideword(spine, "IBM", -0.565, 0.572, 0.181, 0.053, carbon)
            sideword(pod, "UniCredit", -0.324, 0.342, 0.691, 0.079, chalk, 0.245)
            shell(pod, "Y", s, 0.297, 0.456, 0.114)
            sideword(pod, "Ray-Ban", -0.884, 0.253, 0.28, 0.048, chalk, 0.21, 0.29)
            sideword(tail, "IBM", -2.324, 0.706, 0.206, 0.071)
            badge(tail, "Y", s, -2.323, 0.869, 0.091, 0.084)
            sideword(front, "Ray-Ban", 2.213, 0.199, 0.323, 0.075, chalk, -0.087, 0.29)
            for k, wid in [(0.315, 0.073), (0.405, 0.014)]:

                def arc(t, d):
                    return (
                        -1.115 + 1.731 * t,
                        s * (k - 0.18 * (1 - t) ** 3 - 0.138 * t**6 + wid * d),
                    )

                strip(pod, chalk, "Z", s, lambda t: arc(t, 0), lambda t: arc(t, 1), 58, 7, 0.005)
            sideword(cone, "Ferrari", 1.037, 0.379, 0.291, 0.059, chalk, -0.084, 0.18)

            # Small shield and tricolour on the cockpit flank.
            def shield(t, dx):
                return (0.706 + dx * 0.062 * min(1, t * 2.11), 0.404 + 0.141 * t)

            strip(cone, sun, "Y", s, lambda t: shield(t, -1), lambda t: shield(t, 1), 14, 6, 0.02)
            lettering(cone, "Y", s, "SF", 0.706, 0.451, 0.039, 0.017, pureblack, offset=0.029)

            def crest(pts, r=0.0035, ink=pureblack):
                path = []
                for u, v in pts:
                    ray = Vector((0, -s, 0))
                    ok, point, _, _ = cone.ray_cast(
                        Vector((0.706 + 0.089 * u, 3 * s, 0.503 + 0.082 * v)), ray
                    )
                    if ok:
                        path.append(point - ray * 0.027)
                if len(path) > 1:
                    pipe("Scuderia detail", path, r, ink)

            crest([(-0.54, 0.44), (0.53, 0.44)], 0.004, teal)
            crest([(-0.54, 0.352), (0.53, 0.352)], 0.0038, chalk)
            crest([(-0.54, 0.264), (0.53, 0.264)], 0.0038, scarlet)
            crest(
                [
                    (-0.18, -0.278),
                    (-0.102, -0.134),
                    (0.015, -0.048),
                    (-0.026, 0.113),
                    (-0.137, 0.165),
                ],
                0.013,
            )
            crest(
                [
                    (-0.258, 0.058),
                    (-0.2, 0.164),
                    (-0.021, 0.2),
                    (0.083, 0.09),
                    (0.084, -0.028),
                    (0.214, -0.145),
                    (0.14, -0.273),
                ],
                0.0075,
            )
            crest(
                [(0.034, -0.08), (0.26, -0.122), (0.311, -0.23), (0.38, -0.124), (0.29, 0.099)],
                0.005,
            )
            crest([(-0.086, -0.043), (-0.27, -0.064), (-0.36, 0.053)], 0.0045)
            crest([(-0.079, -0.067), (-0.203, -0.097), (-0.289, -0.203), (-0.366, -0.159)], 0.0045)
            crest([(0.132, -0.226), (-0.027, -0.279), (0.031, -0.399), (-0.082, -0.424)], 0.005)
            crest([(0.075, -0.238), (0.045, -0.343), (0.219, -0.368)], 0.005)
            # A small tricolour stripe on the nose shoulder.
            for i, col in enumerate((teal, chalk, scarlet)):
                lateral(cone, 0.814 + i * 0.026, 0.376, 0.027, 0.198, col, 0.009)
        elif papaya:
            # The black diagonal intersects the orange engine-cover tail.
            sideword(spine, "DELL", -1.197, 0.55, 0.194, 0.057, carbon, 0.124)
            sideword(spine, "Gemini", -0.752, 0.735, 0.454, 0.108, chalk, 0.095)
            sideword(spine, "McLaren", -0.566, 0.583, 0.254, 0.039)
            for i, mat in enumerate([blue, scarlet, sun, teal]):
                star(spine, "Y", s, -1.086 + i * 0.024, 0.719, 0.029, mat)
            sideword(tail, "Dropbox", -2.332, 0.846, 0.345, 0.072, carbon)
            lateral(tail, -2.361, 0.598, 0.761, 0.213, carbon)
            sideword(tail, "groq", -2.312, 0.639, 0.171, 0.052)
            sideword(front, "workday", 2.205, 0.206, 0.319, 0.058, carbon)
            sideword(pod, "OKX", 0.249, 0.424, 0.272, 0.091, chalk, 0.147)
            spot(pod, "Y", s, -0.15, 0.354, 0.081, 0.077, scarlet)
            spot(pod, "Y", s, -0.048, 0.37, 0.082, 0.077, sun, 0.016)
            spot(pod, "Y", s, -0.099, 0.362, 0.038, 0.063, orange, 0.018)
            sideword(cone, "DP WORLD", 1.03, 0.389, 0.37, 0.072, chalk, -0.079)
            for j, mat in enumerate((orange, foil)):

                def sweep(t, z):
                    return (
                        -1.235 + 1.856 * t,
                        s * (0.347 + 0.362 * t + 0.145 * sin(pi * t) + z * 0.013 - j * 0.046),
                    )

                strip(
                    pod,
                    mat,
                    "Z",
                    s,
                    lambda t: sweep(t, -0.97),
                    lambda t: sweep(t, 1.02),
                    86,
                    6,
                    0.007,
                )
        else:
            # W17 silver rhombi fade into the engine cover. A turquoise shoulder
            # continues into the turquoise pinstripe bordering the silver nose.
            for k in range(5):
                gap = 0.084 + 0.202 * k

                def rhomb(t, d):
                    return (
                        0.672 - gap - t * 0.294 + d * (0.16 - 0.016 * k),
                        s * (0.293 + 0.417 * t),
                    )

                strip(
                    pod,
                    alloy,
                    "Z",
                    s,
                    lambda t: rhomb(t, -1),
                    lambda t: rhomb(t, 0.11),
                    45,
                    14,
                    0.004,
                )
            across(pod, 0.488, s * 0.51, 0.382, 0.621, alloy)

            def stripe(t, z):
                return (
                    -1.34 + 1.996 * t,
                    s * (0.322 + 0.446 * t + 0.142 * sin(pi * t) + z * 0.014),
                )

            strip(pod, teal, "Z", s, lambda t: stripe(t, -1), lambda t: stripe(t, 1), 76, 5, 0.012)

            def flu(t, d):
                return (
                    -1.36 + 1.982 * t,
                    0.25 + 0.316 * t - 0.023 * sin(pi * t) + d * (0.035 + 0.019 * t),
                )

            strip(pod, teal, "Y", s, lambda t: flu(t, -0.13), lambda t: flu(t, 0.84), 77, 9, 0.009)

            def nose(t, d):
                return (0.329 + 2.189 * t, s * (0.318 - 0.215 * t + d * 0.018))

            strip(cone, teal, "Z", s, lambda t: nose(t, -1), lambda t: nose(t, 1), 74, 4, 0.008)
            for row in range(3):
                for j in range(3):
                    star(
                        spine,
                        "Y",
                        s,
                        -1.411 + j * 0.158 + row * 0.079,
                        0.484 + row * 0.082 + 0.022 * j,
                        0.046,
                    )
            star(spine, "Y", s, -0.699, 0.684, 0.121)
            sideword(spine, "Microsoft", -0.715, 0.875, 0.367, 0.069, chalk, 0.179)
            sideword(spine, "TeamViewer", -0.663, 0.507, 0.432, 0.069, chalk, 0.153)
            sideword(pod, "PETRONAS", -0.089, 0.326, 0.786, 0.091, chalk, 0.212)
            sideword(tail, "Snapdragon", -2.35, 0.891, 0.339, 0.062)
            sideword(front, "Microsoft", 2.247, 0.192, 0.305, 0.056)
            sideword(cone, "AMG", 1.085, 0.443, 0.296, 0.069, pureblack)


def illuminate():
    world = bpy.data.worlds.new("Night hangar")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.16, 0.19, 0.22, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
    scene.world = world
    light("Main softbox", (2.3, -3.9, 5.6), 570, (1, 0.98, 0.95), 5, 2.7, roll=0.41)
    light("Edge", (-1.6, 4.1, 2.89), 932, (0.76, 0.856, 1), 7, 0.6, roll=0.09)
    light("White accent", (-3.117, -1.5, 3.12), 470, (0.94, 0.96, 1), 0.61, 3.86, roll=0.12)
    light("Roof", (0, 0.2, 5.02), 235, (0.91, 0.945, 1), 0.67, 5.53, roll=0.31)
    light("Fill", (4.36, 1.23, 1.126), 265, (0.911, 0.947, 1), 2.65, 1.18)
    light("Low side", (0, -5, 0.62), 122, (0.69, 0.786, 1), 4.9, 0.56, aim=(0, 0, 0.42))


def lookat(cam, where, focal=(0, 0, 0.49), roll=0):
    cam.location = where
    if where[0] == 0 and where[1] == 0:
        cam.rotation_euler = (0, 0, 0)
    else:
        cam.rotation_euler = (
            (Vector(focal) - cam.location).to_track_quat("-Z", "Y") @ Quaternion((0, 0, 1), roll)
        ).to_euler()


def setup():
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.transparent_max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.render.threads_mode = "FIXED"
    scene.render.threads = min(9, os.cpu_count() or 4)
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = args.format
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.quality = 92
    scene.render.image_settings.compression = 30
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.exposure = -0.645 if custom else -0.415
    scene.render.use_persistent_data = True
    d = bpy.data.cameras.new("Broadcast camera")
    camera = bpy.data.objects.new("Camera", d)
    scene.collection.objects.link(camera)
    d.type = "ORTHO"
    scene.camera = camera
    return camera


def compose(cam, key):
    shots = {
        "top": ((0, 0, 10), (0.11, 0, 0.36), 5.675, 0.39),
        "hero": ((7.1, -11.8, 4.263), (0.028, 0, 0.461), 5.52, 0.4375),
        "side": ((0.8, -11.8, 1.612), (0.102, 0, 0.492), 5.61, 0.267),
        "chase": ((-6.1, -11.2, 4.997), (0.1, 0, 0.395), 5.605, 0.479),
        "high": ((5.099, -8.6, 9.318), (0.086, 0, 0.392), 5.77, 0.646),
        "low": ((10.94, -9.5, 3.506), (0.017, 0, 0.465), 5.084, 0.46),
        "low2": ((12.65, -8, 3.746), (-0.025, 0, 0.422), 4.621, 0.49),
    }
    loc, target, lens, aspect = shots[key]
    lookat(cam, loc, target)
    cam.data.ortho_scale = lens
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * aspect)


if __name__ == "__main__":
    build_car()
    graphics()
    illuminate()
    cam = setup()
    for view in args.angle.split(","):
        compose(cam, view)
        if args.save and view == args.angle.split(",")[0]:
            bpy.ops.wm.save_as_mainfile(
                filepath=str((args.out / "gapframe-chassis.blend").resolve()), compress=True
            )
        scene.render.filepath = str(
            (
                args.out / ((style + "-" if custom else "") + view + "." + args.format.lower())
            ).resolve()
        )
        bpy.ops.render.render(write_still=True)
        print(view, scene.render.filepath, flush=True)
