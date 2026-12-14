"""Rebuild the P04 trial PNGs and paper composites with Python and Pillow."""

import hashlib
import json
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFilter
from PIL.PngImagePlugin import PngInfo

ROOT = Path(__file__).resolve().parents[1]
OBJECTS = ROOT / "docs/study/04-objects"
PILOT = ROOT / "docs/study/04-pilot"
ASSETS = ROOT / "assets"
PAPER = "#f5edda"
DATE = "2026-12-14"
# V-ASSET rejects an empty reviewer; the main session replaces this once it has looked at each part.
REVIEWER = "pending-main-session"


def ramp(value, start, finish):
    t = min(1, max(0, (value - start) / (finish - start)))
    return t * t * (3 - 2 * t)


def interpolate(value, points):
    for (a, x), (b, y) in zip(points, points[1:]):
        if value <= b:
            return x + (y - x) * min(1, max(0, (value - a) / (b - a)))
    return points[-1][1]


def alpha_image(image, alpha):
    result = Image.new("RGBA", image.size)
    result.paste(image, mask=alpha.point(lambda a: 255 if a else 0))
    result.putalpha(alpha)
    return result


def mask_polygon(size, points, blur):
    mask = Image.new("L", size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(blur))


def clip(image, mask):
    return alpha_image(image, ImageChops.multiply(image.getchannel("A"), mask))


def partition(image, weights, opacity, front_is_selected=True):
    """Split native alpha so source-over at frame opacity restores it at rest."""
    original = image.getchannel("A")
    selected = ImageChops.multiply(original, weights)
    remainder = []
    for full, share in zip(original.getdata(), selected.getdata()):
        # Either piece may be the front layer, as with the sleeve and sash.
        front = share if front_is_selected else full - share
        back = round((full - front) / (1 - opacity * front / 255))
        remainder.append(back if front_is_selected else front)
    alpha = Image.new("L", image.size)
    alpha.putdata(remainder)
    if front_is_selected:
        return alpha_image(image, alpha), alpha_image(image, selected)
    selected.putdata([round((a - b) / (1 - opacity * b / 255))
                      for a, b in zip(original.getdata(), remainder)])
    return alpha_image(image, alpha), alpha_image(image, selected)


def field_mask(image, weight):
    box = image.getchannel("A").getbbox()
    left, top, right, bottom = box
    field = Image.new("L", (right - left, bottom - top))
    field.putdata([round(255 * weight(x + 0.5, y + 0.5))
                   for y in range(top, bottom) for x in range(left, right)])
    result = Image.new("L", image.size)
    result.paste(field, (left, top))
    return result


def warp(image, bounds, inverse):
    # Use short mesh intervals so taper and shifts are smooth between landmarks.
    left, top, right, bottom = bounds
    mesh = []
    for y in range(top, bottom, 8):
        for x in range(left, right, 8):
            r, b = min(x + 8, right), min(y + 8, bottom)
            corners = [inverse(u, v) for u, v in [(x, y), (x, b), (r, b), (r, y)]]
            mesh.append(((x, y, r, b), tuple(c for p in corners for c in p)))
    return image.transform(image.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)


def pine_slices(image, bones, project):
    # Keep the bark and its wavy edge, trimming the two procedural side branches.
    main = clip(image, mask_polygon(image.size, [
        (962, 388), (1037, 359), (1112, 310), (1178, 278), (1189, 274),
        (1198, 284), (1210, 278), (1225, 271), (1270, 224), (1315, 212),
        (1323, 271), (1268, 303), (1212, 326), (1125, 365), (1090, 386),
        (1080, 397), (1076, 403), (1066, 409), (1010, 443), (962, 444),
    ], 2.5))
    joints = [
        (1016, 414, project(bones["main-5"])),
        (1071, 380, project(bones["lateral-6"])),
        (1142, 324, project(bones["main-6"])),
        (1208, 290, project(bones["lateral-7"])),
        (1276, 253, project(bones["main-7"])),
    ]
    along_x = [(px, sx) for sx, _, (px, _) in joints]
    source_y = [(px, sy) for _, sy, (px, _) in joints]
    target_y = [(px, py) for _, _, (px, py) in joints]
    x0, x1 = along_x[0][0], along_x[-1][0]
    along_x = [(x0 - 70, 946), *along_x, (x1 + 50, 1326)]
    source_y = [(x0 - 70, 410), *source_y, (x1 + 50, 209)]
    target_y = [(x0 - 70, 437), *target_y, (x1 + 50, 228)]
    taper = [(x0 - 20, 1.0), (x1 + 22, 1.0)]
    main = warp(main, (963, 225, 1368, 464), lambda x, y: (
        interpolate(x, along_x),
        interpolate(x, source_y) + (y - interpolate(x, target_y)) / interpolate(x, taper),
    ))
    tx, ty = project(bones["main-6"])
    # Follow the grain diagonally through this joint and leave the dark knot to main-6.
    main = clip(main, field_mask(main, lambda x, y:
        ramp(x, x0 - 9 + 0.16 * (y - 429), x0 + 5 + 0.16 * (y - 429)) *
        (1 - ramp(x, x1 - 7 + 0.22 * (y - 271), x1 + 10 + 0.22 * (y - 271)))))
    main5, main6 = partition(main, field_mask(main, lambda x, y:
        ramp(x - tx - 0.46 * (y - ty) - 1.8 * math.sin((y - ty) / 5), -12, 12)), 0.75)

    droop = clip(image, mask_polygon(image.size, [
        (488, 520), (602, 522), (610, 516), (622, 515), (632, 524),
        (643, 558), (722, 568), (736, 675), (485, 662),
    ], 2))
    u, v = project(bones["twig-4"])
    a, b = project(bones["needles-4"])
    twig = warp(droop, (477, 521, 763, 777), lambda x, y: (
        x - interpolate(y, [(v, u - 618), (b, a - 615), (b + 100, a - 615)]),
        interpolate(y, [(v - 22, 509), (v, 524), (b, 563), (b + 124, 687)]),
    ))
    twig = clip(twig, field_mask(twig, lambda x, y:
        ramp(y - v - 0.18 * (x - u), -9, 3)))
    # The upper fan stays attached to its own fork. The lower fan gets the
    # diagonal stem from the fork onward, with no cut through its needles.
    hinge = mask_polygon(twig.size, [
        (a - 11, b - 4), (a - 6, b - 9), (a + 4, b - 10), (a + 18, b - 7),
        (a + 130, b + 4), (a + 132, b + 143), (a - 32, b + 133),
        (a - 30, b + 75), (a - 16, b + 32), (a - 10, b + 14),
    ], 2)
    twig4, needles4 = partition(twig, hinge, 0.75)
    return {"main-5": main5, "main-6": main6, "twig-4": twig4, "needles-4": needles4}


def texture_patch(image, source_box, points, blur, opacity=1):
    """Extend the sampled wash and grain into an occluded polygon."""
    left = math.floor(min(x for x, _ in points) - 4 * blur)
    top = math.floor(min(y for _, y in points) - 4 * blur)
    right = math.ceil(max(x for x, _ in points) + 4 * blur)
    bottom = math.ceil(max(y for _, y in points) + 4 * blur)
    patch = image.crop(source_box).resize((right - left, bottom - top), Image.Resampling.BICUBIC)
    mask = mask_polygon(patch.size, [(x - left, y - top) for x, y in points], blur)
    if opacity < 1:
        mask = mask.point(lambda a: round(a * opacity))
    result = Image.new("RGBA", image.size)
    result.paste(clip(patch, mask), (left, top))
    return result


def person_slices(image, bones, project):
    opacity = 0.92
    body, head = partition(image, field_mask(image, lambda x, y:
        1 - ramp(y - interpolate(x, [(490, 303), (520, 305), (548, 312), (575, 330),
                                     (594, 347), (616, 333), (626, 312), (670, 323)]), -12, 13)),
        opacity)
    # A neck tongue sits behind the moving cut, using the source neck wash.
    neck = texture_patch(image, (534, 276, 588, 299),
                         [(526, 300), (558, 301), (578, 316), (589, 344), (563, 336), (530, 320)], 4, 0.78)
    body = Image.alpha_composite(neck, body)

    # Follow the near shoe's upper and its crossing of the far shoe.
    shoe_mask = mask_polygon(image.size, [
        (548, 1424), (565, 1416), (580, 1407), (602, 1399), (615, 1406), (631, 1420),
        (664, 1424), (700, 1443), (705, 1485), (561, 1485), (562, 1456),
        (566, 1446), (561, 1439), (549, 1434),
    ], 2.3)
    foot = clip(body, shoe_mask)
    # The chosen near shoe retains its own toe and painted sole. The far shoe is proc.
    hem = [(290, 1413), (358, 1440), (421, 1433), (467, 1416), (506, 1414),
           (543, 1412), (567, 1408), (588, 1401), (611, 1398), (631, 1400), (678, 1409)]
    body = clip(body, field_mask(body, lambda x, y: 1 - ramp(y - interpolate(x, hem), -3, 6)))

    sash_mask = mask_polygon(image.size, [
        (135, 979), (245, 918), (303, 870), (353, 838), (393, 810), (447, 798),
        (497, 781), (538, 763), (558, 755), (563, 790), (543, 806), (494, 820),
        (442, 835), (411, 852), (374, 867), (354, 891), (308, 910), (262, 962), (212, 1011),
        (163, 1039), (133, 1024),
    ], 4)
    body, sash = partition(body, sash_mask, opacity)
    sash_underlay = texture_patch(image, (422, 846, 487, 908),
        [(387, 798), (431, 790), (479, 778), (529, 758), (551, 762), (551, 802),
         (502, 821), (452, 832), (407, 855), (392, 845)], 8, 0.86)
    body = Image.alpha_composite(sash_underlay, body)

    # The sleeve follows the dominant ink fold from shoulder to the hanging cuff.
    sleeve_mask = mask_polygon(image.size, [
        (491, 370), (518, 361), (575, 375), (629, 413), (686, 499), (790, 613), (800, 1005),
        (727, 1065), (648, 1075), (589, 1060), (563, 1032), (548, 989),
        (539, 946), (538, 881), (545, 829), (549, 778), (539, 713), (522, 651),
        (509, 588), (511, 542), (510, 483), (495, 419),
    ], 12)
    body, sleeve = partition(body, sleeve_mask, opacity)
    elbow_x, elbow_y = project(bones["forearm"])
    upper, forearm = partition(sleeve, field_mask(sleeve, lambda x, y:
        ramp(y - elbow_y + 0.30 * (x - elbow_x) + 9 * math.sin((x - elbow_x) / 54), -17, 18)),
        opacity)
    # A small textured backing for the upper sleeve near the shoulder and elbow.
    arm_underlay = texture_patch(image, (454, 467, 504, 621),
        [(510, 419), (553, 431), (572, 498), (594, 558), (618, 637), (632, 688),
         (599, 696), (569, 633), (544, 560), (519, 502)], 11, 0.48)
    body = Image.alpha_composite(arm_underlay, body)

    def inner_leg(source, start, end, widths, blur, alpha):
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy)
        points = [(start[0] + t * dx + width * dy / length,
                   start[1] + t * dy - width * dx / length) for t, width in widths]
        return texture_patch(image, source, points, blur, alpha)

    hip = project(bones["nearThigh"])
    knee = project(bones["nearShin"])
    ankle = project(bones["nearFoot"])
    thigh = inner_leg((428, 932, 495, 1036), hip, knee,
        [(-.08, -14), (0, -29), (.44, -34), (.92, -20), (1.11, -13),
         (1.12, 14), (.93, 21), (.45, 29), (0, 30), (-.08, 13)], 8, 0.48)
    shin = inner_leg((503, 1208, 556, 1382), knee, ankle,
        [(-.12, -11), (-.06, -18), (.32, -20), (.72, -23), (.92, -18),
         (.99, -10), (1.0, 11), (.9, 18), (.51, 22), (.15, 21), (-.07, 15)], 5, 0.66)
    # The top of the shoe is occluded by the hem in the reference.
    vamp = texture_patch(image, (586, 1426, 623, 1445),
        [(551, 1428), (558, 1411), (569, 1405), (591, 1403), (608, 1410), (623, 1425)], 3, 0.93)
    foot = Image.alpha_composite(vamp, foot)
    return {"torso": body, "head": head, "upperArm": upper, "forearm": forearm,
            "nearThigh": thigh, "nearShin": shin, "nearFoot": foot, "sash": sash}


def write_asset(image, anchor, tip, name, group, metadata):
    left, top, right, bottom = image.getchannel("A").getbbox()
    left = math.floor(min(left, anchor[0], tip[0])) - 4
    top = math.floor(min(top, anchor[1], tip[1])) - 4
    right = math.ceil(max(right, anchor[0], tip[0])) + 5
    bottom = math.ceil(max(bottom, anchor[1], tip[1])) + 5
    image = image.crop((left, top, right, bottom))
    path = f"p04/{group}-{name}.png"
    output = ASSETS / path
    anchor, tip = [[round(x - left, 6), round(y - top, 6)] for x, y in (anchor, tip)]
    # The joints are also written into the PNG itself (tEXt), away from the visible pixels, so
    # V-ASSET can compare them with the manifest without trusting either copy alone.
    info = PngInfo()
    info.add_text("animi-anchor", f"{anchor[0]:.6f},{anchor[1]:.6f}")
    info.add_text("animi-tip", f"{tip[0]:.6f},{tip[1]:.6f}")
    image.save(output, optimize=True, pnginfo=info)

    return {"path": path, "source": f"slice of docs/study/04-objects/{group}.png",
            "prompt": metadata["prompt"], "reviewer": REVIEWER, "date": DATE, "painting": "04",
            "role": "rig-part", "kind": "bone", "layer": f"{group}/{name}",
            "anchor": anchor, "tip": tip, "pixels": list(image.size),
            "sha256": hashlib.sha256(output.read_bytes()).hexdigest(),
            "pxPerUnit": metadata["pxPerUnit"]}


def draw_image(surface, part, asset, image, width):
    ax, ay = asset["anchor"]
    tx, ty = asset["tip"]
    theta = math.radians(part["worldDeg"]) - math.atan2(ty - ay, tx - ax)
    scale = width * part["length"] / math.hypot(tx - ax, ty - ay)
    a, b = math.cos(theta) * scale, math.sin(theta) * scale
    x, y = width * part["x"], width * part["y"]
    corners = [(x + a * (u - ax) - b * (v - ay), y + b * (u - ax) + a * (v - ay))
               for u, v in [(0, 0), (image.width, 0), (0, image.height), image.size]]
    left = math.floor(min(u for u, _ in corners)) - 3
    top = math.floor(min(v for _, v in corners)) - 3
    right = math.ceil(max(u for u, _ in corners)) + 3
    bottom = math.ceil(max(v for _, v in corners)) + 3
    a, b = a / scale ** 2, b / scale ** 2
    # Work at source density before minification to keep fine needle marks.
    ss = max(1, min(6, math.ceil(1 / scale)))
    out = image.transform(((right - left) * ss, (bottom - top) * ss), Image.Transform.AFFINE,
        (a / ss, b / ss, ax + a * (left - x) + b * (top - y),
         -b / ss, a / ss, ay - b * (left - x) + a * (top - y)), Image.Resampling.BICUBIC)
    if ss != 1:
        out = out.resize((right - left, bottom - top), Image.Resampling.LANCZOS)
    out.putalpha(out.getchannel("A").point(lambda a: round(a * part["alpha"])))
    surface.alpha_composite(out, (left, top))


def draw_proc(surface, part, width, ink):
    # Exact proc outlines for the uncut neighbours, rendered with supersampling.
    theta = math.radians(part["worldDeg"])
    ss = 3
    sx, sy = part["shapeScale"]

    def project(px, py):
        x, y = px * part["width"] * sx, py * part["height"] * sy
        a, b = math.cos(theta), math.sin(theta)
        return (width * ss * (part["x"] + a * x - b * y),
                width * ss * (part["y"] + b * x + a * y))

    shapes = []
    circles = []
    for shape in part["shapes"]:
        if "points" in shape:
            points = [project(x, y) for x, y in shape["points"]]
            if shape["radius"]:
                radius = width * ss * shape["radius"] * part["width"] * sx
                circles.extend((x, y, radius) for x, y in points)
                shapes.append((points, max(1, round(2 * radius))))
            else:
                shapes.append((points, 0))
        else:
            cx, cy = shape["center"]
            rx, ry = shape["axes"]
            shapes.append(([project(cx + rx * math.cos(t / 15), cy + ry * math.sin(t / 15))
                            for t in range(95)], 0))
    points = [p for shape, _ in shapes for p in shape]
    for x, y, r in circles:
        points.extend([(x - r, y - r), (x + r, y + r)])
    left = math.floor(min(x for x, _ in points) / ss) - 2
    top = math.floor(min(y for _, y in points) / ss) - 2
    right = math.ceil(max(x for x, _ in points) / ss) + 2
    bottom = math.ceil(max(y for _, y in points) / ss) + 2
    mask = Image.new("L", ((right - left) * ss, (bottom - top) * ss))
    draw = ImageDraw.Draw(mask)
    alpha = round(255 * part["alpha"])
    for shape, stroke in shapes:
        local = [(x - left * ss, y - top * ss) for x, y in shape]
        if stroke:
            draw.line(local, fill=alpha, width=stroke)
        else:
            draw.polygon(local, fill=alpha)
    for x, y, r in circles:
        x, y = x - left * ss, y - top * ss
        draw.ellipse((x - r, y - r, x + r, y + r), fill=alpha)
    overlay = Image.new("RGBA", (right - left, bottom - top), ink)
    overlay.putalpha(mask.resize(overlay.size, Image.Resampling.LANCZOS))
    surface.alpha_composite(overlay, (left, top))


GREY = "#b9b5ad"
REGIONS = {
    "pine": [("A main-5/6", ["main-5", "main-6"]), ("B twig-4/needles-4", ["twig-4", "needles-4"])],
    "literatus": [("person", ["torso", "head", "upperArm", "forearm", "nearThigh", "nearShin",
                              "nearFoot", "sash"])],
}


def part_extent(part, asset):
    ax, ay = asset["anchor"]
    tx, ty = asset["tip"]
    w, h = asset["pixels"]
    theta = math.radians(part["worldDeg"]) - math.atan2(ty - ay, tx - ax)
    scale = part["length"] / math.hypot(tx - ax, ty - ay)
    a, b = math.cos(theta) * scale, math.sin(theta) * scale
    xs, ys = [], []
    for u, v in [(0, 0), (w, 0), (0, h), (w, h)]:
        xs.append(part["x"] + a * (u - ax) - b * (v - ay))
        ys.append(part["y"] + b * (u - ax) + a * (v - ay))
    return min(xs), min(ys), max(xs), max(ys)


def crop_box(group, ids, poses, assets, margin=0.012):
    boxes = []
    for groups in poses["cases"].values():
        for part in groups[group]:
            if part["id"] in ids:
                boxes.append(part_extent(part, assets[f"{group}/{part['id']}"]))
    return (min(b[0] for b in boxes) - margin, min(b[1] for b in boxes) - margin,
            max(b[2] for b in boxes) + margin, max(b[3] for b in boxes) + margin)


def render_crop(group, parts, assets, images, box, width, ink):
    left, top, right, bottom = box
    surface = Image.new("RGBA", (round((right - left) * width), round((bottom - top) * width)), PAPER)
    for part in sorted(parts, key=lambda p: p["z"]):
        shifted = {**part, "x": part["x"] - left, "y": part["y"] - top}
        layer = f"{group}/{part['id']}"
        if layer in assets:
            draw_image(surface, shifted, assets[layer], images[layer], width)
        else:
            # Parts outside the trial are only indicated, in pale grey.
            draw_proc(surface, {**shifted, "alpha": part["alpha"] * 0.55}, width, GREY)
    return surface


def source_crop(group, box, width, source):
    meta = next(e for e in source["images"] if e["file"] == f"{group}.png")
    image = Image.open(OBJECTS / f"{group}.png").convert("RGBA")
    left, top, right, bottom = box
    k, (ox, oy) = meta["pxPerUnit"], meta["originPx"]
    crop = image.crop((round(ox + left * k), round(oy + top * k), round(ox + right * k), round(oy + bottom * k)))
    crop = crop.resize((round((right - left) * width), round((bottom - top) * width)), Image.Resampling.LANCZOS)
    surface = Image.new("RGBA", crop.size, PAPER)
    surface.alpha_composite(crop)
    return surface


def write_sheet(group, poses, assets, images, source):
    from PIL import ImageFont
    font = ImageFont.load_default()
    regions = REGIONS[group]
    columns = []
    for label, ids in regions:
        box = crop_box(group, ids, poses, assets)
        for width in (640, 2560):
            cells = [("source", source_crop(group, box, width, source))]
            for case in ("rest", "gust", "max"):
                cells.append((case, render_crop(group, poses["cases"][case][group], assets,
                                                images, box, width, poses["palette"]["ink"])))
            columns.append((f"{label} @{width}", cells))
    pad, head = 12, 18
    # Rows are states; columns are region x size. Row height follows the tallest cell in the row.
    row_h = [max(c[1][r][1].height for c in columns) for r in range(4)]
    col_w = [max(cell[1].width for cell in c[1]) for c in columns]
    sheet = Image.new("RGB", (sum(col_w) + pad * (len(columns) + 1), head + sum(row_h) + pad * 5), "#e6dfce")
    draw = ImageDraw.Draw(sheet)
    x = pad
    for (label, cells), w in zip(columns, col_w):
        draw.text((x, 4), label, fill="#222", font=font)
        y = head + pad
        for r, (name, cell) in enumerate(cells):
            draw.text((x + 2, y + 2), name, fill="#a33", font=font)
            sheet.paste(cell.convert("RGB"), (x, y))
            y += row_h[r] + pad
        x += w + pad
    sheet.save(PILOT / f"sheet-{group}.png", optimize=True)


def main():
    (ASSETS / "p04").mkdir(parents=True, exist_ok=True)
    source = json.loads((OBJECTS / "manifest.json").read_text())
    poses = json.loads(subprocess.check_output(["node", ROOT / "tools/p04-pilot-poses.mjs"]))
    manifest_path = ASSETS / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    assets = {}
    for group, slicer in [("pine", pine_slices), ("literatus", person_slices)]:
        name = f"{group}.png"
        meta = next(entry for entry in source["images"] if entry["file"] == name)
        image = Image.open(OBJECTS / name).convert("RGBA")
        bones = {part["id"]: part for part in poses["cases"]["rest"][group]}

        def project(bone, tip=False):
            x, y = (bone["tipX"], bone["tipY"]) if tip else (bone["x"], bone["y"])
            return tuple(o + p * meta["pxPerUnit"] for o, p in zip(meta["originPx"], (x, y)))

        for id, pixels in slicer(image, bones, project).items():
            bone = bones[id]
            entry = write_asset(pixels, project(bone), project(bone, True), id, group, meta)
            assets[entry["layer"]] = entry

    manifest["assets"] = [entry for entry in manifest["assets"] if entry["layer"] not in assets]
    manifest["assets"].extend(assets.values())
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    images = {layer: Image.open(ASSETS / asset["path"]) for layer, asset in assets.items()}
    for group in ("pine", "literatus"):
        write_sheet(group, poses, assets, images, source)


if __name__ == "__main__":
    main()
