"""build_shot.py — the Blender (pro) route: the SAME starter shot, rebuilt and rendered in Cycles.

  blender -b -P blender/build_shot.py -- --frames 1-120 --res 540x960 --out out/blender/

It reads blender/direction.json + blender/tex/*.png, written by `npm run export-direction` in starter/
from starter/src/direction.ts. So the camera, the timing, every pose and every face swap are the ones
the three.js render shows; only the renderer changes: real bounced light (Cycles), soft area shadows,
glossy lacquer and a polished floor that reflects the lamps, depth haze, bloom on the lanterns.

Options (after the `--`):
  --frames 1-120   1-based range (frame 1 = direction frame 0). One number renders one still; "1,41,110" renders a few.
  --res 540x960    output size (tests 540x960; final 1080x1920)
  --out DIR        PNG frames go to DIR/frame_0001.png...; with a full range also DIR/hook_blender.mp4
  --spp 20         Cycles samples (adaptive, OIDN denoise on the GPU). 20 is the measured final recipe.
  --volume         add a thin light haze (god rays from the key light). Costs more; off by default.
  --save FILE      also save the built scene as a .blend you can open (direction frame of the first rendered frame)
  --look k=v,...    light/grade multipliers (see LOOK below)
  --cpu            force the CPU (no GPU found / testing)
Nothing opens on screen: Blender runs in the background (-b). Render times are written to DIR/timing.json.
"""
import bpy, json, math, os, subprocess, sys, time
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def opt(name, default=None, flag=False):
    if name not in argv: return default
    return True if flag else argv[argv.index(name) + 1]


D = json.load(open(os.path.join(HERE, "direction.json"), encoding="utf-8"))
fr = opt("--frames", f"1-{D['duration']}")
FRAMES = []
for part in fr.split(","):                                   # "1-120", "41" or "1,41,110"
    a, b = (part.split("-") + [part])[:2]
    FRAMES += list(range(int(a), int(b) + 1))
F0, F1 = FRAMES[0], FRAMES[-1]
RW, RH = map(int, opt("--res", "540x960").lower().split("x"))
OUT = os.path.abspath(opt("--out", "out/blender/"))
SPP = int(opt("--spp", 20))
os.makedirs(OUT, exist_ok=True)
# Light and grade, in one place. Multipliers over the three.js values (candela -> watts x 4*pi).
# Override for a test: --look lamp=3,key=4,sky=1.5,exposure=0.3,sat=1.25
LOOK = {"lamp": 5.5, "key": 6.0, "sky": 0.3, "exposure": 0.25, "sat": 1.2, "floor_rough": 0.66, "bloom": 0.5,
        "face": 2.4, "key_soft": 0.55, "lamp_soft": 0.08, "haze": 0.012, "shell": 3.0,
        "sun": 1.6, "sun_angle": 2.0, "sky_pano": 1.0, "mist": 0.25, "mist_start": 4.0, "mist_depth": 14.0, "ao": 0.45, "contact": 0.55, "edge_blur": 0.005, "glow_thr": 2.5, "floor_sat": 0.72}
LOOK.update(D.get("look", {}))   # the shot can override the look (the starter ships its v1 look: flat, grey, no bloom)
FILL = "#8f9cb0"        # cool, neutral fill from below (replaces the hemisphere's violet: no purple cast)
HAZE = "#a88470"        # warm light haze: far things fade into lamp-lit air (depth)
for kv in (opt("--look", "") or "").split(","):
    if "=" in kv: LOOK[kv.split("=")[0]] = float(kv.split("=")[1])

# ---------- helpers ----------
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # three.js (Y up) -> Blender (Z up)


def M(a):  # 12 numbers (3 basis columns + translation, three.js space) -> Blender world matrix
    return C @ Matrix(((a[0], a[3], a[6], a[9]), (a[1], a[4], a[7], a[10]), (a[2], a[5], a[8], a[11]), (0, 0, 0, 1)))


def V(p): return (C @ Vector((p[0], p[1], p[2], 1))).to_3d()


def lin(h, k=1.0):  # sRGB hex -> linear RGBA
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple([k * (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c] + [1.0])


def node(nt, t, loc=(0, 0), **kw):
    n = nt.nodes.new(t); n.location = loc
    for k, v in kw.items(): setattr(n, k, v)
    return n


# ---------- clean scene + render recipe (Cycles GPU, 20 spp adaptive, OIDN on GPU, persistent data, no motion blur) ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
cy = sc.cycles
dev = "CPU"
if not opt("--cpu", flag=True):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dt in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = dt; prefs.get_devices()
        except TypeError:
            continue
        gpus = [d for d in prefs.devices if d.type == dt]
        if gpus:
            for d in prefs.devices: d.use = d.type == dt
            dev = dt; break
cy.device = "GPU" if dev != "CPU" else "CPU"
cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
if hasattr(cy, "denoising_use_gpu"): cy.denoising_use_gpu = dev != "CPU"
cy.max_bounces = 8; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transmission_bounces = 2
cy.transparent_max_bounces = 24; cy.volume_bounces = 0
cy.caustics_reflective = cy.caustics_refractive = False
cy.sample_clamp_indirect = 4.0; cy.blur_glossy = 1.0
sc.render.use_persistent_data = True
sc.render.use_motion_blur = False
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RW, RH, 100
sc.render.fps = D["fps"]
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
sc.render.film_transparent = False
# colour like the reference: filmic contrast, saturated, warm (the three.js side uses ACES + a CSS grade)
vs = sc.view_settings
vs.view_transform = "AgX"
for look in ("AgX - Medium High Contrast", "AgX - Punchy", "Medium High Contrast"):
    try: vs.look = look; break
    except TypeError: pass
vs.exposure = LOOK["exposure"]

# ---------- textures and materials ----------
IMG = {}


def img(tid, clip=False):
    if tid not in IMG:
        im = bpy.data.images.load(os.path.join(HERE, "tex", tid if "." in tid else tid + ".png"), check_existing=True)
        im.alpha_mode = "STRAIGHT"; IMG[tid] = im
    return IMG[tid]


MAT, MAPPING, HEADIMG = {}, {}, {}
floor_mats = set()


def tex_chain(nt, md, loc=(-900, 0)):
    """UV -> mapping (three.js repeat/offset) -> image. Returns (image node, mapping node)."""
    uv = node(nt, "ShaderNodeTexCoord", (loc[0] - 400, loc[1]))
    mp = node(nt, "ShaderNodeMapping", (loc[0] - 200, loc[1]))
    mp.inputs["Scale"].default_value = (md["repeat"][0], md["repeat"][1], 1)
    mp.inputs["Location"].default_value = (md["offset"][0], md["offset"][1], 0)
    nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])
    ti = node(nt, "ShaderNodeTexImage", loc); ti.image = img(md["map"])
    ti.interpolation = "Cubic" if md["kind"] == "surface" else "Linear"
    nt.links.new(mp.outputs["Vector"], ti.inputs["Vector"])
    return ti, mp


def make_surface(md, floor=False):
    m = bpy.data.materials.new(md["id"][:20]); nt = m.node_tree; nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial", (400, 0))
    bs = node(nt, "ShaderNodeBsdfPrincipled", (100, 0))
    lambert = md["type"] == "MeshLambertMaterial"
    rough = 0.9 if lambert else md["roughness"]
    if floor: rough = LOOK["floor_rough"]                                  # polished floor that reflects the lamps (pro route)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = md["metalness"]
    bs.inputs["Specular IOR Level"].default_value = 0.25 if lambert else (0.3 if floor else 0.5)
    col = lin(md["color"] or "#ffffff")
    base = None
    if md["map"]:
        ti, mp = tex_chain(nt, md); MAPPING[md["id"]] = mp
        mul = node(nt, "ShaderNodeMix", (-300, 100), data_type="RGBA", blend_type="MULTIPLY")
        mul.inputs[0].default_value = 1.0; mul.inputs[7].default_value = col
        src = ti.outputs["Color"]
        if floor:                                            # calmer, less orange floor: tiles read, not a glow
            fs = node(nt, "ShaderNodeHueSaturation", (-450, 200)); fs.inputs["Saturation"].default_value = LOOK["floor_sat"]
            fs.inputs["Value"].default_value = 0.95; nt.links.new(src, fs.inputs["Color"]); src = fs.outputs["Color"]
        nt.links.new(src, mul.inputs[6]); base = mul.outputs[2]
        nt.links.new(base, bs.inputs["Base Color"])
        if md["kind"] == "surface" and not lambert:          # painted relief: joints and brush tones catch the light
            bump = node(nt, "ShaderNodeBump", (-150, -250)); bump.inputs["Strength"].default_value = 0.12 if not floor else 0.35
            bump.inputs["Distance"].default_value = 0.02
            nt.links.new(ti.outputs["Color"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    else:
        bs.inputs["Base Color"].default_value = col
    ei = md["emissiveIntensity"]
    if md["emissiveFromMap"] and base is not None and ei > 0:
        nt.links.new(base, bs.inputs["Emission Color"]); bs.inputs["Emission Strength"].default_value = ei
    elif md["emissive"] and md["emissive"] != "#000000" and ei > 0:
        bs.inputs["Emission Color"].default_value = lin(md["emissive"])
        bs.inputs["Emission Strength"].default_value = ei * (LOOK["shell"] if ei > 1 else 1.0)  # lantern shells glow and bloom
    nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_steel(md):
    """Sword: bright polished steel (it reads silver, never grey) and a glowing edge that blooms."""
    m = bpy.data.materials.new("steel"); nt = m.node_tree; nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial", (400, 0)); bs = node(nt, "ShaderNodeBsdfPrincipled", (100, 0))
    nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])
    if md["emissive"] == "#ffffff":                          # the edge strip
        bs.inputs["Base Color"].default_value = (1, 1, 1, 1); bs.inputs["Emission Color"].default_value = (1, 0.97, 0.9, 1)
        bs.inputs["Emission Strength"].default_value = 2.5
    elif md["metalness"] > 0.8:                              # the blade
        bs.inputs["Base Color"].default_value = lin("#f2f6fb"); bs.inputs["Metallic"].default_value = 1.0
        bs.inputs["Roughness"].default_value = 0.16
        lw = node(nt, "ShaderNodeLayerWeight", (-300, -200)); lw.inputs["Blend"].default_value = 0.35
        ramp = node(nt, "ShaderNodeMath", (-100, -200), operation="MULTIPLY_ADD"); ramp.inputs[1].default_value = -0.5; ramp.inputs[2].default_value = 0.75
        nt.links.new(lw.outputs["Facing"], ramp.inputs[0])
        bs.inputs["Emission Color"].default_value = lin("#e6eef8"); nt.links.new(ramp.outputs[0], bs.inputs["Emission Strength"])
    else:                                                    # guard and grip keep their colours
        bs.inputs["Base Color"].default_value = lin(md["color"] or "#ffffff"); bs.inputs["Metallic"].default_value = md["metalness"]
        bs.inputs["Roughness"].default_value = max(0.25, md["roughness"])
    return m


def make_card(md, actor):
    """Face card: painted face, self-lit 42 % like the reference, and a normal bent into a dome so the real
    lamps shade it like a ball (the shadow side follows the light). Soft alpha edge."""
    m = bpy.data.materials.new(f"card_{actor}"); nt = m.node_tree; nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial", (900, 0))
    ti, _ = tex_chain(nt, md, (-700, 200)); ti.extension = "CLIP"; HEADIMG[actor] = ti
    uv = node(nt, "ShaderNodeTexCoord", (-1100, -300))
    sep = node(nt, "ShaderNodeSeparateXYZ", (-900, -300)); nt.links.new(uv.outputs["UV"], sep.inputs[0])
    b = md["bend"]

    def axis(v, loc):
        vt = node(nt, "ShaderNodeVectorTransform", loc, vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD")
        vt.inputs[0].default_value = v
        nr = node(nt, "ShaderNodeVectorMath", (loc[0] + 180, loc[1]), operation="NORMALIZE"); nt.links.new(vt.outputs[0], nr.inputs[0])
        return nr.outputs[0]

    def q(ch, k, loc):  # (uv - 0.5) * 2 * k
        mm = node(nt, "ShaderNodeMath", loc, operation="MULTIPLY_ADD")
        nt.links.new(sep.outputs[ch], mm.inputs[0]); mm.inputs[1].default_value = 2 * k; mm.inputs[2].default_value = -k
        return mm.outputs[0]

    sx = node(nt, "ShaderNodeVectorMath", (-300, -200), operation="SCALE"); nt.links.new(axis((1, 0, 0), (-700, -150)), sx.inputs[0]); nt.links.new(q("X", b, (-600, -350)), sx.inputs["Scale"])
    sy = node(nt, "ShaderNodeVectorMath", (-300, -400), operation="SCALE"); nt.links.new(axis((0, 1, 0), (-700, -500)), sy.inputs[0]); nt.links.new(q("Y", b * 0.8, (-600, -650)), sy.inputs["Scale"])
    geo = node(nt, "ShaderNodeNewGeometry", (-300, 0))
    a1 = node(nt, "ShaderNodeVectorMath", (-100, -150), operation="ADD"); nt.links.new(geo.outputs["Normal"], a1.inputs[0]); nt.links.new(sx.outputs[0], a1.inputs[1])
    a2 = node(nt, "ShaderNodeVectorMath", (50, -250), operation="ADD"); nt.links.new(a1.outputs[0], a2.inputs[0]); nt.links.new(sy.outputs[0], a2.inputs[1])
    nn = node(nt, "ShaderNodeVectorMath", (200, -250), operation="NORMALIZE"); nt.links.new(a2.outputs[0], nn.inputs[0])
    dif = node(nt, "ShaderNodeBsdfDiffuse", (350, 150)); nt.links.new(ti.outputs["Color"], dif.inputs["Color"]); nt.links.new(nn.outputs[0], dif.inputs["Normal"])
    em = node(nt, "ShaderNodeEmission", (350, 0)); nt.links.new(ti.outputs["Color"], em.inputs["Color"]); em.inputs["Strength"].default_value = md["emissiveIntensity"] * LOOK["face"]
    add = node(nt, "ShaderNodeAddShader", (550, 100)); nt.links.new(dif.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    tr = node(nt, "ShaderNodeBsdfTransparent", (550, -100))
    mix = node(nt, "ShaderNodeMixShader", (720, 0)); nt.links.new(ti.outputs["Alpha"], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(add.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def make_sky(md):
    """Sky panorama of the rum short: shown as painted (emission), seen by the camera only, never fogged (pass index 1)."""
    m = bpy.data.materials.new("sky"); nt = m.node_tree; nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial", (400, 0)); ti, _ = tex_chain(nt, md)
    em = node(nt, "ShaderNodeEmission", (100, 0)); em.inputs["Strength"].default_value = LOOK["sky_pano"]
    src = ti.outputs["Color"]
    if "sky_sat" in LOOK:                                     # washed-out sky (v1): less colour, a little towards white
        hs_ = node(nt, "ShaderNodeHueSaturation", (-100, 150)); hs_.inputs["Saturation"].default_value = LOOK["sky_sat"]; nt.links.new(src, hs_.inputs["Color"])
        mw = node(nt, "ShaderNodeMix", (0, 150), data_type="RGBA"); mw.inputs[0].default_value = LOOK.get("sky_white", 0.0)
        nt.links.new(hs_.outputs["Color"], mw.inputs[6]); mw.inputs[7].default_value = (0.8, 0.86, 0.9, 1); src = mw.outputs[2]
    nt.links.new(src, em.inputs["Color"]); nt.links.new(em.outputs[0], out.inputs["Surface"])
    return m


def make_ink(md):
    """Inverted-hull ink outline: only the back faces show, in plum ink; the front faces are see-through."""
    m = bpy.data.materials.new("ink"); nt = m.node_tree; nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial", (400, 0))
    geo = node(nt, "ShaderNodeNewGeometry", (-200, 150))
    em = node(nt, "ShaderNodeEmission", (0, -100)); em.inputs["Color"].default_value = lin(md["color"]); em.inputs["Strength"].default_value = 1.0
    tr = node(nt, "ShaderNodeBsdfTransparent", (0, 50))
    mix = node(nt, "ShaderNodeMixShader", (200, 0)); nt.links.new(geo.outputs["Backfacing"], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


# ---------- meshes ----------
GEO = {g["id"]: g for g in D["geometries"]}
MD = {m["id"]: m for m in D["materials"]}
MESH = {}
for mr in D["meshes"]:
    if mr["actor"] is None and GEO[mr["geometry"]]["type"] == "PlaneGeometry" and not mr.get("role"): floor_mats.add(mr["material"])


def build_mesh(g):
    if g["id"] in MESH: return MESH[g["id"]]
    P, N, U, I = g["position"], g["normal"], g["uv"], g["index"]
    nv = len(P) // 3
    verts = [(P[3 * i], P[3 * i + 1], P[3 * i + 2]) for i in range(nv)]
    idx = I if I else list(range(nv))
    faces = [(idx[3 * i], idx[3 * i + 1], idx[3 * i + 2]) for i in range(len(idx) // 3)]
    faces = [f for f in faces if len(set(f)) == 3]
    me = bpy.data.meshes.new(g["type"]); me.from_pydata(verts, [], faces)
    if U:
        uvl = me.uv_layers.new(name="UV")
        lv = [0] * len(me.loops); me.loops.foreach_get("vertex_index", lv)
        uvl.data.foreach_set("uv", [c for v in lv for c in (U[2 * v], U[2 * v + 1])])
    me.validate(clean_customdata=False)
    if N:
        me.shade_smooth()
        me.normals_split_custom_set_from_vertices([(N[3 * i], N[3 * i + 1], N[3 * i + 2]) for i in range(nv)])
    MESH[g["id"]] = me
    return me


col_set = bpy.data.collections.new("set"); sc.collection.children.link(col_set)
SEA_MAP = []
col_cast = bpy.data.collections.new("cast"); sc.collection.children.link(col_cast)
OBJ = {}
for mr in D["meshes"]:
    md = MD[mr["material"]]
    key = (mr["material"], mr["actor"]) if md["kind"] == "card" else mr["material"]
    if "_sword_" in mr["name"] and md["kind"] == "surface":
        key = ("sword", mr["material"])
        if key not in MAT: MAT[key] = make_steel(md)
    if key not in MAT:
        MAT[key] = make_card(md, mr["actor"]) if md["kind"] == "card" else make_ink(md) if md["kind"] == "ink" else make_sky(md) if md["kind"] == "sky" else make_surface(md, mr["material"] in floor_mats)
    ob = bpy.data.objects.new(mr["name"], build_mesh(GEO[mr["geometry"]]))
    if not ob.data.materials: ob.data.materials.append(None)   # mesh data is shared (a part and its ink hull):
    ob.material_slots[0].link = "OBJECT"; ob.material_slots[0].material = MAT[key]  # so the material lives on the object
    (col_cast if mr["actor"] else col_set).objects.link(ob)
    ob.matrix_world = M(mr["matrix"])
    ob.visible_shadow = bool(mr["castShadow"])               # same as three.js: lantern shells don't block their own lamp
    if md["kind"] in ("ink", "sky"):                         # outline and sky: seen by the camera only
        ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = ob.visible_transmission = ob.visible_volume_scatter = False
    if md["kind"] == "sky": ob.pass_index = 1                # no depth haze on the sky (masked in the compositor)
    if mr.get("role") == "sea": SEA_MAP.append(MAPPING.get(mr["material"]))
    OBJ[mr["name"]] = ob
CAST = [OBJ[n] for n in D["castOrder"]]

# ---------- the deck: assets/deck.glb (exported from the rum short) imported as it is ----------
if D.get("deck"):
    glb = os.path.join(HERE, "..", D["deck"]["file"])
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("deck", None); col_set.objects.link(root)
    root.matrix_world = M(D["deck"]["matrix"]) @ C.inverted()   # glTF is already Z-up: undo C on the right
    ink = make_ink({"color": D["deck"]["ink"] or "#24120a"})
    for o in new:
        for c in list(o.users_collection): c.objects.unlink(o)
        col_set.objects.link(o)
        if o.parent is None: o.parent = root
        if o.type == "MESH" and not o.name.startswith("ink_"):     # the deck's paint as it ships: same saturation as world.ts (DECK_SAT)
            for ms in o.material_slots:
                mt = ms.material
                if not mt or mt.get("raw_paint"): continue
                bsdf = next((n for n in mt.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if not bsdf: continue
                lk = bsdf.inputs["Base Color"].links
                hsn = mt.node_tree.nodes.new("ShaderNodeHueSaturation"); hsn.inputs["Saturation"].default_value = D["deck"].get("saturation", 1.0); hsn.inputs["Value"].default_value = D["deck"].get("value", 1.0)
                if lk: mt.node_tree.links.new(lk[0].from_socket, hsn.inputs["Color"])
                else: hsn.inputs["Color"].default_value = bsdf.inputs["Base Color"].default_value
                mt.node_tree.links.new(hsn.outputs["Color"], bsdf.inputs["Base Color"]); mt["raw_paint"] = 1
        if o.type == "MESH" and o.name.startswith("ink_") and not D["deck"].get("ink"):   # shipped without outlines on the world
            o.hide_render = True; o.hide_viewport = True; continue
        if o.type == "MESH" and o.name.startswith("ink_"):
            o.data.materials.clear(); o.data.materials.append(ink)
            o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_volume_scatter = False
    print(f"[build_shot] deck.glb: {len(new)} objects", flush=True)

# ---------- soft contact shadow under each puppet's feet (follows the feet every frame) ----------
FEET = {}
for i, mr in enumerate(D["meshes"]):
    if mr["actor"] and GEO[mr["geometry"]]["type"] == "SphereGeometry" and mr["matrix"][10] < 0.1 and mr["name"] in D["castOrder"]:
        FEET.setdefault(mr["actor"], []).append(D["castOrder"].index(mr["name"]))
cm = bpy.data.materials.new("contact"); nt = cm.node_tree; nt.nodes.clear()
o_ = node(nt, "ShaderNodeOutputMaterial", (500, 0)); tc_ = node(nt, "ShaderNodeTexCoord", (-500, 0))
gr_ = node(nt, "ShaderNodeTexGradient", (-300, 0), gradient_type="SPHERICAL"); nt.links.new(tc_.outputs["Object"], gr_.inputs[0])
pw_ = node(nt, "ShaderNodeMath", (-100, 0), operation="POWER"); pw_.inputs[1].default_value = 1.6; nt.links.new(gr_.outputs["Fac"], pw_.inputs[0])
k_ = node(nt, "ShaderNodeMath", (50, 0), operation="MULTIPLY"); k_.inputs[1].default_value = LOOK["contact"]; nt.links.new(pw_.outputs[0], k_.inputs[0])
d_ = node(nt, "ShaderNodeBsdfDiffuse", (100, -150)); d_.inputs["Color"].default_value = lin("#1c0f0c")
t_ = node(nt, "ShaderNodeBsdfTransparent", (100, 150)); mx_ = node(nt, "ShaderNodeMixShader", (300, 0))
nt.links.new(k_.outputs[0], mx_.inputs[0]); nt.links.new(t_.outputs[0], mx_.inputs[1]); nt.links.new(d_.outputs[0], mx_.inputs[2]); nt.links.new(mx_.outputs[0], o_.inputs["Surface"])
cmesh = bpy.data.meshes.new("contact"); cmesh.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)]); cmesh.materials.append(cm)
CONTACT = {}
for a in FEET:
    ob = bpy.data.objects.new(f"contact_{a}", cmesh); col_cast.objects.link(ob)
    ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = False
    CONTACT[a] = ob


def set_contact(fd):
    for a, idx in FEET.items():
        P = [fd["cast"][i]["m"] for i in idx]
        x = sum(p[9] for p in P) / len(P); z = sum(p[11] for p in P) / len(P)
        w = max(abs(P[0][9] - P[-1][9]), 0.1)
        ob = CONTACT[a]; ob.location = V((x, 0.004, z)); ob.scale = (w * 1.3 + 0.22, (w * 1.3 + 0.22) * 0.55, 1)
HEADS = {mr["name"]: mr["actor"] for mr in D["meshes"] if mr["isHead"]}
BODIES = {mr["name"]: mr["material"] for mr in D["meshes"] if mr["isBody"]}

# ---------- lights ----------
W = 4 * math.pi                                             # three.js candela -> Blender watts (same pixel scale)
for L in D["lights"]:
    if L["type"] == "point":
        ld = bpy.data.lights.new("lantern", "POINT"); ld.energy = L["intensity"] * W * LOOK["lamp"]; ld.color = lin(L["color"])[:3]
        ld.shadow_soft_size = LOOK["lamp_soft"]
        ld.use_shadow = L.get("shadow", True)
        ob = bpy.data.objects.new("lantern", ld); ob.location = V(L["pos"]); col_set.objects.link(ob)
    elif L["type"] == "spot":
        ld = bpy.data.lights.new("key", "SPOT"); ld.energy = L["intensity"] * W * LOOK["key"]; ld.color = lin(L["color"])[:3]
        ld.spot_size = 2 * L["angle"]; ld.spot_blend = L["penumbra"]; ld.shadow_soft_size = LOOK["key_soft"]
        ob = bpy.data.objects.new("key", ld); p, t = V(L["pos"]), V(L["target"]); ob.location = p
        ob.visible_glossy = False                            # its reflection on the polished floor was a hot orange blob
        ob.rotation_euler = (t - p).to_track_quat("-Z", "Y").to_euler(); col_set.objects.link(ob)
    elif L["type"] == "directional":                         # moonlight of the rum short at dusk
        ld = bpy.data.lights.new("moon", "SUN"); ld.energy = L["intensity"] * LOOK["sun"]; ld.color = lin(L["color"])[:3]; ld.angle = math.radians(LOOK["sun_angle"])
        ob = bpy.data.objects.new("moon", ld); p, t = V(L["pos"]), V(L["target"]); ob.location = p
        ob.rotation_euler = (t - p).to_track_quat("-Z", "Y").to_euler(); col_set.objects.link(ob)
    elif L["type"] == "hemi":                               # hemisphere light -> world: warm sky above, violet below
        wo = bpy.data.worlds.new("world"); sc.world = wo; nt = wo.node_tree; nt.nodes.clear()
        out = node(nt, "ShaderNodeOutputWorld", (600, 0))
        tc = node(nt, "ShaderNodeTexCoord", (-600, 0)); sp = node(nt, "ShaderNodeSeparateXYZ", (-400, 0)); nt.links.new(tc.outputs["Generated"], sp.inputs[0])
        mr_ = node(nt, "ShaderNodeMapRange", (-200, 0)); mr_.inputs[1].default_value = -1; mr_.inputs[2].default_value = 1
        nt.links.new(sp.outputs["Z"], mr_.inputs[0])
        mx = node(nt, "ShaderNodeMix", (0, 0), data_type="RGBA"); mx.inputs[6].default_value = lin(FILL); mx.inputs[7].default_value = lin(L["color"])
        nt.links.new(mr_.outputs[0], mx.inputs[0])
        bg = node(nt, "ShaderNodeBackground", (200, 100)); nt.links.new(mx.outputs[2], bg.inputs["Color"]); bg.inputs["Strength"].default_value = L["intensity"] * LOOK["sky"]
        cam_bg = node(nt, "ShaderNodeBackground", (200, -100)); cam_bg.inputs["Color"].default_value = lin(D["background"])
        lp = node(nt, "ShaderNodeLightPath", (0, 300))
        ms = node(nt, "ShaderNodeMixShader", (400, 0)); nt.links.new(lp.outputs["Is Camera Ray"], ms.inputs[0])
        nt.links.new(bg.outputs[0], ms.inputs[1]); nt.links.new(cam_bg.outputs[0], ms.inputs[2]); nt.links.new(ms.outputs[0], out.inputs["Surface"])
        wo.mist_settings.start = LOOK["mist_start"]; wo.mist_settings.depth = LOOK["mist_depth"]; wo.mist_settings.falloff = "LINEAR"

# ---------- dust motes in the light (same formula as world.ts updateDust) ----------
def h(n):
    x = math.sin(n * 127.1 + 311.7) * 43758.5453
    return x - math.floor(x)


ND = 420
dme = bpy.data.meshes.new("dust"); dme.from_pydata([(0, 0, 0)] * ND, [], [])
dust = bpy.data.objects.new("dust", dme); col_set.objects.link(dust)
dot = bpy.data.objects.new("dust_dot", bpy.data.meshes.new("dot"))
import bmesh
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.011); bm.to_mesh(dot.data); bm.free()
dm = bpy.data.materials.new("dust"); nt = dm.node_tree; nt.nodes.clear()
o_ = node(nt, "ShaderNodeOutputMaterial", (400, 0)); e_ = node(nt, "ShaderNodeEmission"); e_.inputs["Color"].default_value = lin("#ffd8a0"); e_.inputs["Strength"].default_value = 2.5
t_ = node(nt, "ShaderNodeBsdfTransparent"); a_ = node(nt, "ShaderNodeAddShader"); nt.links.new(t_.outputs[0], a_.inputs[0]); nt.links.new(e_.outputs[0], a_.inputs[1]); nt.links.new(a_.outputs[0], o_.inputs["Surface"])
dot.data.materials.append(dm); col_set.objects.link(dot); dot.hide_render = True
dust.instance_type = "VERTS"; dot.parent = dust
dust.visible_shadow = dust.visible_diffuse = dust.visible_glossy = False


def set_dust(f):
    t = f / 30; co = []
    for i in range(ND):
        x = -6 + 12 * h(i) + 0.15 * math.sin(t * 0.4 + i)
        y = ((0.3 + 4.5 * h(i + 99) + t * 0.05 * (0.5 + h(i + 7))) % 4.8) + 0.2
        z = -4 + 8 * h(i + 33) + 0.15 * math.cos(t * 0.3 + i)
        co += [x, -z, y]
    dme.vertices.foreach_set("co", co); dme.update()


# ---------- optional light haze (god rays from the key) ----------
if opt("--volume", flag=True):
    bpy.ops.mesh.primitive_cube_add(size=1); vb = bpy.context.active_object; vb.name = "haze"
    vb.scale = (16, 14, 6); vb.location = (0, -2, 3)
    vm = bpy.data.materials.new("haze"); nt = vm.node_tree; nt.nodes.clear()
    o_ = node(nt, "ShaderNodeOutputMaterial", (300, 0)); pv = node(nt, "ShaderNodeVolumePrincipled")
    pv.inputs["Density"].default_value = LOOK["haze"]; pv.inputs["Anisotropy"].default_value = 0.35; pv.inputs["Color"].default_value = lin("#ffe2c8")
    nt.links.new(pv.outputs[0], o_.inputs["Volume"]); vb.data.materials.append(vm)
    cy.volume_step_rate = 4.0; cy.volume_bounces = 0

# ---------- camera ----------
cd = bpy.data.cameras.new("cam"); cd.sensor_fit = "VERTICAL"; cd.clip_start = 0.05; cd.clip_end = 3000
cam = bpy.data.objects.new("cam", cd); sc.collection.objects.link(cam); sc.camera = cam

# ---------- compositor: depth haze (three.js fog), bloom on the lamps, saturation, vignette ----------
vl = sc.view_layers[0]; vl.use_pass_mist = True; vl.use_pass_ambient_occlusion = True; vl.use_pass_object_index = True
if D.get("deck"):                                            # open sea: haze only if the three.js scene has fog (the starter ships without it)
    if D.get("fog"): sc.world.mist_settings.start = D["fog"]["near"]; sc.world.mist_settings.depth = D["fog"]["far"] - D["fog"]["near"]; HAZE = D["fog"]["color"]
    else: LOOK["mist"] = 0.0
sc.world.light_settings.distance = 0.5
ct = bpy.data.node_groups.new("comp", "CompositorNodeTree"); sc.compositing_node_group = ct
ct.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
rl = node(ct, "CompositorNodeRLayers", (-800, 0))
fog = node(ct, "ShaderNodeMix", (-600, 0), data_type="RGBA")
mist_k = node(ct, "ShaderNodeMath", (-700, 200), operation="MULTIPLY"); mist_k.inputs[1].default_value = LOOK["mist"]
ao = node(ct, "ShaderNodeMix", (-700, -150), data_type="RGBA", blend_type="MULTIPLY"); ao.inputs[0].default_value = LOOK["ao"]
ct.links.new(rl.outputs["Image"], ao.inputs[6]); ct.links.new(rl.outputs["Ambient Occlusion"], ao.inputs[7])  # painted contact darkening
idm = node(ct, "CompositorNodeIDMask", (-900, 300)); ct.links.new(rl.outputs["Object Index"], idm.inputs[0])
try: idm.index = 1
except AttributeError: idm.inputs["Index"].default_value = 1
nsk = node(ct, "ShaderNodeMath", (-800, 250), operation="SUBTRACT"); nsk.inputs[0].default_value = 1.0; ct.links.new(idm.outputs[0], nsk.inputs[1])
mm = node(ct, "ShaderNodeMath", (-750, 220), operation="MULTIPLY"); ct.links.new(rl.outputs["Mist"], mm.inputs[0]); ct.links.new(nsk.outputs[0], mm.inputs[1])
ct.links.new(mm.outputs[0], mist_k.inputs[0]); ct.links.new(mist_k.outputs[0], fog.inputs[0])
ct.links.new(ao.outputs[2], fog.inputs[6]); fog.inputs[7].default_value = lin(HAZE)
gl = node(ct, "CompositorNodeGlare", (-400, 0))
for k, v in (("Type", "Fog Glow"), ("Quality", "High")):
    try: gl.inputs[k].default_value = v
    except Exception: pass
gl.inputs["Threshold"].default_value = LOOK["glow_thr"]; gl.inputs["Strength"].default_value = LOOK["bloom"]; gl.inputs["Size"].default_value = 0.6
ct.links.new(fog.outputs[2], gl.inputs["Image"])
hs = node(ct, "CompositorNodeHueSat", (-200, 0)); hs.inputs["Saturation"].default_value = LOOK["sat"]
ct.links.new(gl.outputs["Image"], hs.inputs["Image"])
el = node(ct, "CompositorNodeEllipseMask", (-200, -300)); el.inputs["Size"].default_value = (1.05, 0.95)
bl = node(ct, "CompositorNodeBlur", (0, -300)); bl.inputs["Size"].default_value = (RW * 0.18, RW * 0.18)
ct.links.new(el.outputs["Mask"], bl.inputs["Image"])
dark = node(ct, "ShaderNodeMix", (0, -100), data_type="RGBA"); dark.inputs[0].default_value = 0.38; dark.inputs[7].default_value = lin("#140810")
eb = node(ct, "CompositorNodeBlur", (0, 200)); eb.inputs["Size"].default_value = (RW * LOOK["edge_blur"], RW * LOOK["edge_blur"])
ct.links.new(hs.outputs["Image"], eb.inputs["Image"])
soft = node(ct, "ShaderNodeMix", (100, 150), data_type="RGBA")          # sharp in the centre, soft toward the edges
ct.links.new(bl.outputs["Image"], soft.inputs[0]); ct.links.new(eb.outputs["Image"], soft.inputs[6]); ct.links.new(hs.outputs["Image"], soft.inputs[7])
ct.links.new(soft.outputs[2], dark.inputs[6])
vig = node(ct, "ShaderNodeMix", (200, 0), data_type="RGBA")
ct.links.new(bl.outputs["Image"], vig.inputs[0]); ct.links.new(dark.outputs[2], vig.inputs[6]); ct.links.new(soft.outputs[2], vig.inputs[7])
go = node(ct, "NodeGroupOutput", (400, 0)); ct.links.new(vig.outputs[2], go.inputs[0])


# ---------- per frame: camera, cast, faces, robes, dust ----------
def pose(i):
    fd = D["frames"][i]
    cam.matrix_world = M(fd["camera"]); cd.angle_y = math.radians(fd["fov"])
    for ob, e, name in zip(CAST, fd["cast"], D["castOrder"]):
        ob.matrix_world = M(e["m"])
        if "tex" in e:
            ti = HEADIMG[HEADS[name]]
            if ti.image.name != e["tex"] + ".png": ti.image = img(e["tex"])
        if "off" in e:
            mp = MAPPING[BODIES[name]]
            if abs(mp.inputs["Location"].default_value[0] - e["off"]) > 1e-5: mp.inputs["Location"].default_value[0] = e["off"]
    set_dust(i); set_contact(fd)
    if "sea" in fd:                                          # the sea flows past the ship, same offset as three.js
        for mp in SEA_MAP:
            if mp: mp.inputs["Location"].default_value[0], mp.inputs["Location"].default_value[1] = fd["sea"][0], fd["sea"][1]


print(f"[build_shot] device={dev} res={RW}x{RH} spp={SPP} frames {F0}-{F1} objects={len(OBJ)}", flush=True)
if opt("--save"):
    pose(F0 - 1); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt("--save")))
times = []
for f in FRAMES:
    t0 = time.time()
    pose(f - 1)
    sc.render.filepath = os.path.join(OUT, f"frame_{f:04d}.png")
    bpy.ops.render.render(write_still=True)
    times.append(round(time.time() - t0, 2))
    print(f"[build_shot] frame {f} {times[-1]} s", flush=True)

steady = times[1:] if len(times) > 1 else times
info = {"res": f"{RW}x{RH}", "spp": SPP, "device": dev, "frames": fr, "first_frame_s": times[0],
        "s_per_frame": round(sum(steady) / len(steady), 2), "total_s": round(sum(times), 1)}
json.dump(info, open(os.path.join(OUT, f"timing_{RW}x{RH}_{fr.replace(',', '_')}.json"), "w"), indent=1)
print("[build_shot] timing", info, flush=True)
if FRAMES == list(range(1, D["duration"] + 1)):
    try:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-framerate", str(D["fps"]), "-start_number", str(F0), "-i", os.path.join(OUT, "frame_%04d.png"),
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", os.path.join(OUT, "hook_blender.mp4")], check=True)
        print("[build_shot] video", os.path.join(OUT, "hook_blender.mp4"), flush=True)
    except Exception as ex:
        print("[build_shot] ffmpeg not found or failed; the PNG frames are in", OUT, ex, flush=True)
