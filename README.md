# ferin.cart

My portfolio: projects as 3D game cartridges on a retro-handheld style shelf.

Live: https://francistavora.github.io/

Plain HTML, CSS and JS, no build step. To add a project, add an object to `projects.js`.

After adding a .jpg picture, run `python3 tools/make_sizes.py` (needs Pillow) to make the phone and thumbnail copies in `assets/sm/` and `assets/thumbs/`. Without them the site falls back to the full-size .jpg.
