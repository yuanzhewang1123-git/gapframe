"""Pack the original Blender cars into indexed browser geometry.

Usage: python source/export_cars.py PATH_TO_MODELS [--output DIRECTORY]
Requires Blender's bpy package and NumPy. Only geometry, paint labels and
wheel pivots are serialized. No Blender file metadata is copied.
"""
import argparse
import gzip
import json
import struct
from pathlib import Path

import bpy
import numpy as np


def columns(rows, field, dimensions, dtype):
    result = np.empty((len(rows), dimensions), dtype=dtype)
    rows.foreach_get(field, result.ravel())
    return result


def ordered_triangles(indices):
    """Canonicalize rotations and order without reversing face winding."""
    tri = indices.reshape(-1, 3)
    first = tri.argmin(axis=1)
    tri = tri[np.arange(len(tri))[:, None], (first[:, None] + np.arange(3)) % 3]
    return tri[np.lexsort((tri[:, 2], tri[:, 1], tri[:, 0]))].ravel()


def evaluated_data(obj, mesh, pivot):
    mesh.calc_loop_triangles()
    if not len(mesh.loop_triangles):
        return None
    positions = columns(mesh.vertices, "co", 3, np.float32)
    normals = columns(mesh.corner_normals, "vector", 3, np.float32)
    loop_vertices = columns(mesh.loops, "vertex_index", 1, np.int32).ravel()
    triangles = columns(mesh.loop_triangles, "loops", 3, np.int32)
    transform = np.asarray(obj.matrix_world)
    linear = transform[:3, :3]
    # Convert Blender's Z-up frame to the road renderer's Y-up frame.
    xyz = (positions @ linear.T + transform[:3, 3])[:, [0, 2, 1]] * [1, 1, -1] - pivot
    normal = (normals @ np.linalg.inv(linear))[:, [0, 2, 1]] * [1, 1, -1]
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-10)
    if np.linalg.det(linear) < 0:
        triangles = triangles[:, ::-1]
    corners = triangles.ravel()
    data = np.hstack([
        np.rint(xyz[loop_vertices[corners]] * 10000),
        np.rint(normal[corners] * 127),
    ])
    if not np.all(np.isfinite(data)) or np.max(np.abs(data)) >= 32768:
        raise ValueError(f"Outside the packed coordinate range: {obj.name}")
    return data.astype("<i2")


def pack_group(pivot, by_material, paints):
    info = {"pivot": [round(float(x), 6) for x in pivot], "groups": []}
    arrays = []
    for paint in sorted(by_material):
        vertices = np.concatenate(by_material[paint], axis=0)
        info["groups"].append([paints.index(paint), len(vertices)])
        arrays.append(vertices)
    vertices, indices = np.unique(np.concatenate(arrays, axis=0), axis=0, return_inverse=True)
    indices = indices.ravel()
    # Blender may enumerate equivalent geometry in a different order between
    # scene builds. Keep draw ranges intact and order faces within each paint.
    offset = 0
    for _, length in info["groups"]:
        span = slice(offset, offset + length)
        indices[span] = ordered_triangles(indices[span])
        offset += length
    info.update(v=len(vertices), i=indices.size)
    payload = [
        vertices[:, :3].astype("<i2").T.copy().tobytes(),
        vertices[:, 3:].astype(np.int8).T.copy().tobytes(),
        indices.astype("<u4" if len(vertices) >= 65536 else "<u2").tobytes(),
    ]
    return info, payload, vertices


def export(key, source, output):
    file = source / key / (key + ".blend")
    bpy.ops.wm.open_mainfile(filepath=str(file.resolve()), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    objects = sorted(scene.objects, key=lambda obj: obj.name)
    for obj in objects:
        if obj.type in ["FONT", "CURVE"]:
            obj.data.resolution_u = min(obj.data.resolution_u, 4)
        for modifier in obj.modifiers:
            if modifier.type == "SUBSURF":
                modifier.levels = min(modifier.render_levels, 0 if "Slick" in obj.name else 1)
            if modifier.type == "BEVEL":
                modifier.segments = min(modifier.segments, 2)
    graph = bpy.context.evaluated_depsgraph_get()
    roots = [obj for obj in objects if obj.name.startswith("Axis  /  ")]
    if len(roots) != 4:
        raise ValueError("Expected one pivot per wheel")
    pivots = [np.zeros(3, dtype=np.float32)] + [
        np.array(obj.matrix_world.translation, np.float32)[[0, 2, 1]] * [1, 1, -1]
        for obj in roots
    ]
    batches = [{} for _ in pivots]
    for obj in objects:
        if obj.hide_render or obj.type not in ["MESH", "CURVE", "FONT", "SURFACE"]:
            continue
        group = 0
        parent = obj.parent
        while parent:
            if parent in roots:
                group = roots.index(parent) + 1
                break
            parent = parent.parent
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        if not mesh:
            continue
        try:
            data = evaluated_data(evaluated, mesh, pivots[group])
            if data is None:
                continue
            if obj.active_material is None:
                raise ValueError(f"Missing paint: {obj.name}")
            batches[group].setdefault(obj.active_material.name, []).append(data)
        finally:
            evaluated.to_mesh_clear()

    paints = sorted({name for batch in batches for name in batch})
    header = {"key": key, "paints": paints, "batches": []}
    buffers = []
    for group, (pivot, batch) in enumerate(zip(pivots, batches)):
        info, data, vertices = pack_group(pivot, batch, paints)
        header["batches"].append(info)
        buffers.extend(data)
        if group == 0:
            header["nose"] = float(vertices[:, 0].max() / 10000)
            header["tail"] = float(vertices[:, 0].min() / 10000)
            header["width"] = float(np.ptp(vertices[:, 2].astype(np.int32)) / 10000)
    content = json.dumps(header, separators=(",", ":")).encode()
    raw = struct.pack("<I", len(content)) + content + b"".join(buffers)
    output.mkdir(parents=True, exist_ok=True)
    encoded = gzip.compress(raw, compresslevel=8, mtime=0)
    (output / (key + ".car.gz")).write_bytes(encoded)
    print(key, len(encoded), sum(batch["i"] for batch in header["batches"]) // 3, "triangles", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "models")
    args = parser.parse_args()
    for livery in ("sf26", "w17", "mcl40", "neutral"):
        export(livery, args.source, args.output)
