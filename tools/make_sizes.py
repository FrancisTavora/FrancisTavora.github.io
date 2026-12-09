"""Make the smaller picture copies the site uses (run from the repo root after adding a .jpg to projects.js).

assets/X.jpg -> assets/sm/X.webp (800 px wide, phones) and assets/thumbs/X.webp (240 px, gallery thumbs).
Needs Pillow. If a copy is missing the site falls back to the original .jpg.
"""
import os, re
from PIL import Image, ImageOps

for f in sorted(set(re.findall(r'\["(assets/[^"]+\.jpg)"', open("projects.js").read()))):
    im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")  # phone photos: apply the rotation tag
    for d, w, q in (("sm", 800, 80), ("thumbs", 240, 72)):
        out = f.replace("assets/", f"assets/{d}/", 1)[:-4] + ".webp"
        if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(f):
            continue
        os.makedirs(os.path.dirname(out), exist_ok=True)
        w = min(w, im.width)  # never enlarge
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out, "WEBP", quality=q, method=6)
        print("wrote", out)
