"""Independent Cycles study. Open a diaphragm and travel through it to an armillary model."""

import argparse, math, random, sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

args = argparse.ArgumentParser()
args.add_argument("--out", type=Path, required=True)
args.add_argument("--frames", default="0,24,48,72,96,120")
args.add_argument("--count", type=int, default=121)
args.add_argument("--width", type=int, default=800)
args.add_argument("--samples", type=int, default=12)
opt = args.parse_args(sys.argv[sys.argv.index("--") + 1 :])
opt.out.mkdir(exist_ok=True, parents=True)
rand = random.Random(4190)
tau = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
pref = bpy.context.preferences.addons["cycles"].preferences
try:
    pref.compute_device_type = "METAL"
    pref.get_devices()
    for dev in pref.devices:
        dev.use = dev.type == "METAL"
    sc.cycles.device = "GPU" if any(d.use for d in pref.devices) else "CPU"
except (TypeError, RuntimeError):
    sc.cycles.device = "CPU"
sc.cycles.samples = opt.samples
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.045
sc.cycles.max_bounces = 5
sc.cycles.glossy_bounces = 3
sc.render.resolution_x = opt.width
sc.render.resolution_y = round(opt.width * 9 / 16)
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.quality = 93
sc.view_settings.view_transform = "AgX"
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("Dark studio")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.105, 0.145, 0.22, 1)
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.23
wt = sc.world.node_tree
lp = wt.nodes.new("ShaderNodeLightPath")
mixw = wt.nodes.new("ShaderNodeMixShader")
dark = wt.nodes.new("ShaderNodeBackground")
dark.inputs[0].default_value = (0.006, 0.009, 0.015, 1)
wt.links.new(lp.outputs["Is Camera Ray"], mixw.inputs[0])
wt.links.new(wt.nodes["Background"].outputs[0], mixw.inputs[1])
wt.links.new(dark.outputs[0], mixw.inputs[2])
wt.links.new(mixw.outputs[0], wt.nodes["World Output"].inputs[0])


def material(name, color, metal, rough, texture=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bs = nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    if texture:
        n = nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = texture
        n.inputs["Detail"].default_value = 2
        tc = nodes.new("ShaderNodeTexCoord")
        m.node_tree.links.new(tc.outputs["Object"], n.inputs["Vector"])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*[rough * 0.65] * 3, 1)
        ramp.color_ramp.elements[1].color = (*[min(rough * 1.5 + 0.035, 0.9)] * 3, 1)
        m.node_tree.links.new(n.outputs["Fac"], ramp.inputs[0])
        m.node_tree.links.new(ramp.outputs[0], bs.inputs["Roughness"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.13
        bump.inputs["Distance"].default_value = 0.008
        m.node_tree.links.new(n.outputs["Fac"], bump.inputs["Height"])
        m.node_tree.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    return m


brass = material("Machined phosphor bronze", (0.51, 0.23, 0.059), 0.88, 0.235, 115)
edge = material("Polished worn rim", (0.68, 0.46, 0.21), 0.95, 0.16, 180)
gunmetal = material(
    "Gunmetal anodised aluminium", (0.038, 0.06, 0.073), 0.84, 0.28, 142
)
blade = material("Blued spring steel", (0.037, 0.076, 0.091), 0.72, 0.25, 360)
steel = material("Polished steel", (0.49, 0.60, 0.65), 0.92, 0.2, 120)
black = material("Black enamel", (0.008, 0.017, 0.021), 0.23, 0.32, 63)
ivory = material("Etched index paint", (0.82, 0.81, 0.62), 0.18, 0.33)
red = material("Vermilion index", (0.63, 0.032, 0.011), 0.26, 0.28)
blue = material("Deep lapis globe", (0.011, 0.095, 0.16), 0.46, 0.22, 40)


def mesh(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def rad(lat, r, z):
    return (r * math.cos(lat), r * math.sin(lat), z)


def lathe(name, profile, mat, n=128):
    pts = [rad(tau * j / n, r, z) for z, r in profile for j in range(n)]
    faces = []
    for a in range(len(profile)):
        b = (a + 1) % len(profile)
        for i in range(n):
            faces.append(
                (a * n + i, a * n + (i + 1) % n, b * n + (i + 1) % n, b * n + i)
            )
    ob = mesh(name, pts, faces, mat)
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def ring(name, R, t, z, mat):
    return lathe(
        name,
        [
            (z + t * math.sin(i * tau / 10), R + t * math.cos(i * tau / 10))
            for i in range(10)
        ],
        mat,
    )


def boxmesh(name, boxes, mat):
    verts = []
    faces = []
    for p, w, h, depth, angle in boxes:
        off = len(verts)
        c = math.cos(angle)
        s = math.sin(angle)
        for dz in [-0.5, 0.5]:
            for x, y in [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]:
                verts.append(
                    (
                        p[0] + x * w * c - y * h * s,
                        p[1] + x * w * s + y * h * c,
                        p[2] + dz * depth,
                    )
                )
        faces.extend(
            tuple(off + i for i in q)
            for q in [
                (3, 2, 1, 0),
                (4, 5, 6, 7),
                (0, 1, 5, 4),
                (1, 2, 6, 5),
                (2, 3, 7, 6),
                (3, 0, 4, 7),
            ]
        )
    return mesh(name, verts, faces, mat)


# The lens barrel is hollow, including the far end; the camera can actually pass through it.
lathe(
    "Black barrel",
    [
        (0.02, 1.0),
        (0.08, 1.02),
        (0.09, 1.52),
        (0.02, 1.55),
        (-0.38, 1.55),
        (-0.44, 1.48),
        (-0.44, 1.0),
    ],
    gunmetal,
)
lathe(
    "Bronze outer scale",
    [
        (0.081, 1.19),
        (0.11, 1.21),
        (0.11, 1.46),
        (0.095, 1.49),
        (0.065, 1.48),
        (0.062, 1.19),
    ],
    brass,
)
ring("Red witness circle", 1.49, 0.014, 0.09, red)
for r, z, t, mat in [
    (1.023, 0.08, 0.022, edge),
    (1.185, 0.10, 0.013, steel),
    (1.45, 0.11, 0.009, edge),
    (1.53, -0.04, 0.012, edge),
    (1.53, -0.30, 0.012, edge),
]:
    ring("Rolled machined lip", r, t, z, mat)
for j in range(10):
    ring("Anti-reflection baffle", 0.985, 0.019, -0.39 - j * 0.034, black)
marks = []
ridges = []
slots = []
for i in range(240):
    a = i * tau / 240
    length = 0.105 if i % 10 == 0 else 0.066 if i % 5 == 0 else 0.032
    marks.append((rad(a, 1.36 + length / 2, 0.112), length, 0.007, 0.003, a))
    ridges.append((rad(a, 1.545, -0.17), 0.026, 0.016, 0.22, a))
boxmesh("Fine engraved scale", marks, ivory)
boxmesh("Grip knurl", ridges, gunmetal)


def cylinder(name, r, depth, loc, mat, n=32):
    ob = lathe(
        name,
        [
            (-depth / 2, r * 0.95),
            (-depth * 0.36, r),
            (depth * 0.36, r),
            (depth / 2, r * 0.95),
            (depth / 2, 0.0001),
            (-depth / 2, 0.0001),
        ],
        mat,
        n,
    )
    ob.location = loc
    return ob


for i in range(12):
    a = tau * i / 12 + 0.017
    x, y, z = rad(a, 1.125, 0.097)
    cylinder("Countersunk pivot screw", 0.048, 0.025, (x, y, z), steel)
    slots.append(((x, y, z + 0.013), 0.064, 0.011, 0.003, a + 0.8))
boxmesh("Screwdriver slots", slots, black)
for i in range(12):
    a = tau * i / 12
    text = bpy.data.curves.new("Scale marking", "FONT")
    text.body = str(i * 5)
    text.align_x = "CENTER"
    text.align_y = "CENTER"
    text.size = 0.086
    ob = bpy.data.objects.new("Scale marking", text)
    sc.collection.objects.link(ob)
    ob.location = rad(a, 1.282, 0.114)
    ob.rotation_euler.z = a - math.pi / 2
    text.materials.append(ivory)


def leaf_data(index, r):
    n = 20
    v = []
    f = []
    for j in range(n + 1):
        k = j / n
        a = tau * index / 13 + tau / 13 * k
        for row in range(13):
            d = row / 12
            rr = r + (1.04 - r) * d
            tilt = (1 - d) * (0.66 + 0.32 * k + 0.32 * (1 - r))
            v.append(rad(a + tilt, rr, -0.008 - d * 0.007 + 0.009 * k))
    for j in range(n):
        for row in range(12):
            a = 13 * j + row
            f.append((a, a + 1, a + 14, a + 13))
    return v, f


leaves = []
for i in range(13):
    verts, faces = leaf_data(i, 0.032)
    ob = mesh("Iris leaf", verts, faces, blade)
    ob.shape_key_add(name="Closed")
    key = ob.shape_key_add(name="Open")
    for j, v in enumerate(leaf_data(i, 0.91)[0]):
        key.data[j].co = v
    mod = ob.modifiers.new("Spring steel thickness", "SOLIDIFY")
    mod.thickness = 0.009
    bevel = ob.modifiers.new("Polished leaf edges", "BEVEL")
    bevel.width = 0.003
    bevel.segments = 2
    leaves.append(key)
# The armillary is a second spatial environment beyond the aperture.
origin = Vector((0.13, 0.16, -4.55))


def orb(name, r, loc, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=48, ring_count=32, radius=r, location=loc
    )
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o


orb("Lapis globe", 0.48, origin, blue)
for axis in range(0, 180, 20):
    ob = ring("Terrestrial meridian", 0.482, 0.0027, 0, brass)
    ob.location = origin
    ob.rotation_euler = (math.pi / 2, 0, math.radians(axis))
for lat in [-60, -30, 0, 30, 60]:
    phi = math.radians(lat)
    ob = ring("Latitude", 0.483 * math.cos(phi), 0.0027, 0, brass)
    ob.location = origin + Vector((0, 0, 0.482 * math.sin(phi)))
# An offset pole carries the eye around the globe, and engraved stars give the near view its scale.
celestial = bpy.data.objects.new("Celestial coordinate system", None)
sc.collection.objects.link(celestial)
celestial.location = origin
celestial.rotation_euler = (math.radians(51), math.radians(17), math.radians(-19))
for obj in list(sc.objects):
    if obj.name.startswith(("Lapis globe", "Terrestrial meridian", "Latitude")):
        loc = obj.location.copy()
        obj.parent = celestial
        obj.location = loc - origin


def locus(lon, lat, R=0.484):
    return Vector(
        (
            R * math.cos(lat) * math.cos(lon),
            R * math.cos(lat) * math.sin(lon),
            R * math.sin(lat),
        )
    )


def filament(name, points, thick, mat, parent=None):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = thick
    curve.bevel_resolution = 2
    curve.resolution_u = 2
    poly = curve.splines.new("POLY")
    poly.points.add(len(points) - 1)
    for a, xyz in zip(poly.points, points):
        a.co = (*xyz, 1)
    obj = bpy.data.objects.new(name, curve)
    sc.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


sv = []
sf = []
for group in range(38):
    lo = rand.random() * tau
    la = rand.uniform(-1.1, 1.1)
    pts = []
    for j in range(4 + rand.randrange(4)):
        lo += rand.uniform(-0.12, 0.23)
        la = min(1.36, max(-1.36, la + rand.uniform(-0.15, 0.16)))
        pos = locus(lo, la)
        normal = pos.normalized()
        side = Vector((-math.sin(lo), math.cos(lo), 0))
        up = normal.cross(side)
        ix = len(sv)
        rr = rand.uniform(0.002, 0.007)
        for k in range(10):
            ang = tau * k / 10
            star_radius = rr * (1.48 if k % 2 else 0.51)
            sv.append(
                tuple(pos + star_radius * (side * math.cos(ang) + up * math.sin(ang)))
            )
        sf.append(tuple(ix + k for k in range(10)))
        pts.append(tuple(pos))
    filament("Incised asterism", pts, 0.00084, brass, celestial)
m = mesh("Gold star inlay", sv, sf, edge)
m.parent = celestial
orbits = []
for i, (R, rx, ry, rz) in enumerate(
    [(1.13, 55, 27, 36), (0.94, 11, 62, -20), (0.81, 79, 3, 64), (0.64, 80, 22, -34)]
):
    o = lathe(
        "Gimballed orbital scale",
        [
            (0.019, R - 0.017),
            (0.019, R + 0.017),
            (-0.019, R + 0.017),
            (-0.019, R - 0.017),
        ],
        edge if i % 2 == 0 else brass,
    )
    o.location = origin
    o.rotation_euler = tuple(math.radians(v) for v in (rx, ry, rz))
    orbits.append((o, math.radians(rz)))
    indexmarks = []
    for j in range(144):
        a = j * tau / 144
        size = 0.027 if j % 12 == 0 else 0.013
        indexmarks.append((rad(a, R, 0.020), size, 0.0028, 0.002, a))
    ticks = boxmesh("Orbital divisions", indexmarks, black)
    ticks.parent = o
    for ang in range(0, 360, 30):
        a = math.radians(ang)
        mark = bpy.data.curves.new("Right ascension engraving", "FONT")
        mark.body = str(ang)
        mark.align_x = "CENTER"
        mark.align_y = "CENTER"
        mark.size = 0.027
        ob = bpy.data.objects.new("Burnished numeral", mark)
        sc.collection.objects.link(ob)
        ob.parent = o
        ob.location = rad(a, R, 0.021)
        ob.rotation_euler.z = a - math.pi / 2
        mark.materials.append(black)
    for off in [-0.016, 0.016]:
        bead = ring("Rolled scale edge", R + off, 0.003, 0.019, edge)
        bead.parent = o
    for polarity in [-1, 1]:
        pin = cylinder("Axle head", 0.041, 0.032, (polarity * R, 0, 0.029), steel)
        pin.parent = o
# Three coupled wheels and their pivots reveal how a hand-sized astronomical instrument moves.
wheels = []


def gear(x, y, z, R, teeth):
    prof = []
    faces = []
    steps = teeth * 4
    for surface in range(4):
        for i in range(steps):
            rad0 = R * (1.0 if i % 4 in [1, 2] else 0.92) if surface < 2 else R * 0.68
            h = [0.018, -0.018, -0.018, 0.018][surface]
            prof.append(rad(i / steps * tau, rad0, h))
    for ringi in range(4):
        nxt = (ringi + 1) % 4
        for k in range(steps):
            faces.append(
                (
                    ringi * steps + k,
                    ringi * steps + (k + 1) % steps,
                    nxt * steps + (k + 1) % steps,
                    nxt * steps + k,
                )
            )
    o = mesh("Cut brass gear", prof, faces, brass)
    o.location = origin + Vector((x, y, z))
    wheels.append(o)
    for j in range(5):
        a = tau * j / 5
        sp = boxmesh(
            "Gear spoke", [(rad(a, 0.35 * R, 0), 0.70 * R, 0.055 * R, 0.026, a)], brass
        )
        sp.parent = o
    axis = cylinder("Polished axle", R * 0.14, 0.09, (0, 0, 0.012), steel)
    axis.parent = o
    slot = boxmesh("Axle slot", [((0, 0, 0.06), R * 0.16, 0.009, 0.002, 0.4)], black)
    slot.parent = o


gear(-0.71, -0.75, -0.44, 0.32, 32)
gear(-0.28, -0.91, -0.44, 0.152, 16)
gear(-0.05, -1.0, -0.44, 0.10, 10)
for x in [-1, 1]:
    filament(
        "Gimbal yoke",
        [
            (x * 1.06, 0, -4.58),
            (x * 1.13, -0.26, -4.61),
            (x * 0.91, -0.86, -4.83),
            (x * 0.46, -1.20, -4.88),
            (0, -1.29, -4.91),
        ],
        0.041,
        brass,
    )
for j in range(4):
    ob = boxmesh(
        "Stepped blackwood plinth",
        [
            (
                (0.13, -1.33 - j * 0.054, -4.84),
                0.82 + j * 0.082,
                0.062,
                0.37 + j * 0.06,
                0,
            )
        ],
        black if j % 2 else brass,
    )
sunOrb = orb("Gilded satellite", 0.135, origin, brass)
star_m = material("Luminous star map", (0.70, 0.68, 0.49), 0.22, 0.35)
bs = star_m.node_tree.nodes.get("Principled BSDF")
bs.inputs["Emission Color"].default_value = (0.58, 0.55, 0.34, 1)
bs.inputs["Emission Strength"].default_value = 1
stars = []
for i in range(450):
    x = rand.uniform(-4, 4)
    y = rand.uniform(-2.8, 2.8)
    r = rand.uniform(0.0018, 0.008)
    stars.append(((x, y, -7.0), r, r * 1.05, 0.002, rand.random() * tau))
boxmesh("Pinholes of a brass star chart", stars, star_m)
for r in [1.1, 1.5, 2.1, 2.85, 3.6]:
    q = ring("Ecliptic chart circle", r, 0.0025, -7.0, brass)
    q.location.x = -0.22


def area(name, p, look, power, color, size, shape):
    d = bpy.data.lights.new(name, "AREA")
    d.energy = power
    d.color = color
    d.shape = "RECTANGLE"
    d.size = size
    d.size_y = shape
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = p
    o.rotation_euler = (Vector(look) - o.location).to_track_quat("-Z", "Y").to_euler()


area("Silver softbox", (-2.6, 1.8, 3), (0.2, 0, -0.2), 330, (0.78, 0.90, 1), 3.0, 0.75)
area("Edge strip", (2.4, -0.4, 1.3), (0, 0, -1), 280, (1, 0.69, 0.36), 2.4, 0.43)
area("Studio bounce", (0.2, -2.7, 1.8), (0, 0, -0.1), 95, (0.46, 0.66, 1), 3, 2)
area("Globe key", (-1.8, 1.5, -2.5), origin, 135, (1, 0.82, 0.58), 1.7, 0.63)
area("Globe rim", (2, 1.1, -5.1), origin, 165, (0.53, 0.73, 1), 1.8, 0.45)
area("Low gold reflection", (-0.3, -1.7, -4.8), origin, 56, (1, 0.47, 0.21), 2.3, 0.2)
camdata = bpy.data.cameras.new("Travelling lens")
cam = bpy.data.objects.new("Travelling lens", camdata)
sc.collection.objects.link(cam)
sc.camera = cam
camdata.clip_start = 0.025
camdata.lens = 44
camdata.dof.use_dof = True
camdata.dof.aperture_fstop = 6.3


def ease(x):
    x = max(0, min(1, x))
    return x * x * (3 - 2 * x)


def interpolate(keys, t):
    for a, b in zip(keys, keys[1:]):
        if t <= b[0]:
            v = ease((t - a[0]) / (b[0] - a[0]))
            return Vector(a[1:]).lerp(Vector(b[1:]), v)
    return Vector(keys[-1][1:])


eps = 0.0001


def pose(t):
    aperture = ease((t - 0.07) / 0.55)
    for key in leaves:
        key.value = aperture
    eye = interpolate(
        [
            (0, 0.66, -1.19, 3.48),
            (0.34, 0.16, -0.36, 2.32),
            (0.65, 0.03, -0.025, 0.96),
            (1, -0.34, 0.22, -1.13),
        ],
        t,
    )
    target = interpolate(
        [
            (0, 0.25, -0.30, 0),
            (0.48, 0, 0.02, -0.2),
            (0.66, 0.08, 0.1, -2.5),
            (1, *origin),
        ],
        t,
    )
    forward = (target - eye).normalized()
    side = forward.cross(Vector((0, 1, 0))).normalized()
    up = side.cross(forward)
    orientation = Matrix((side, up, -forward)).transposed().to_quaternion()
    cam.location = eye
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = orientation
    camdata.dof.focus_distance = (target - eye).length
    camdata.lens = 42 - 11 * ease((t - 0.35) / 0.45) + 6 * ease((t - 0.82) / 0.18)
    for j, o in enumerate(wheels):
        o.rotation_euler.z = (1 if j % 2 else -1) * t * (j + 1) * 1.46
    for j, (o, base) in enumerate(orbits):
        o.rotation_euler.z = base + (1 if j % 2 else -1) * t * 0.47
    a = 0.7 + 1.7 * t
    sunOrb.location = origin + Vector(
        (0.88 * math.cos(a), 0.72 * math.sin(a), 0.16 * math.cos(a))
    )


frames = (
    range(opt.count) if opt.frames == "all" else [int(i) for i in opt.frames.split(",")]
)
for i in frames:
    file = opt.out / f"lens-{i:03d}.jpg"
    if file.exists():
        continue
    pose(i / (opt.count - 1))
    sc.render.filepath = str(file)
    bpy.ops.render.render(write_still=True)
    print("FRAME", i, flush=True)
