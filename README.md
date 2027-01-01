# Szafa

A dress-up and fashion-design app. Narcyz, a cat who is mostly interested in himself, shows you round and comments on everything (his lines are in `js/cat.js`); then you edit an avatar, dress it from the wardrobe, or design clothes at the sewing table.

- **Avatar**: realistic 3D body with adjustable gender, height, build, figure (shoulders, breasts, waist, hips and buttocks separately), skin, hair (33 styles), facial hair (13 styles), face shape and features. Keep as many as you like, each with their own outfit.
- **Wardrobe**: about 720 pieces in 270 cuts, plus ready outfits and costumes. Worn pieces can be recoloured.
- **Sewing table**: choose a garment and type, then colour, pattern, draw, add stickers or words, front and back. Finishing smooths the lines and turns the art into embroidery and patches; the original can be kept instead.

## Run it

There is no build step, but it needs a web server (opening the file directly will not work):

    python3 -m http.server

Then open <http://localhost:8000>. The avatars, outfits and designs are stored in that browser, unless you turn on sync.

## Install it in Chrome

Open the app from `http://localhost:8000` or any `https` address, then choose **Install app** in the corner of the room (or the install icon in the address bar). It gets its own window and icon and works offline. Designs are kept per address, so ones made on localhost do not appear on a hosted copy.

`sw.js` does the offline part. After adding or removing files, run `node tools/build_pwa.mjs` to refresh `precache.json` and the icons.

## Sync

The round arrows in the corner of the room connect the app to `<name>/szafa.json` in a private GitHub repository, laid out like the data of Przepisy, Doczytania and Myo. It needs a fine-grained token with *Contents: Read and write* for that repository; the token stays on the device. Designs from all devices are joined, and the later change to a design or an avatar (with its outfit) wins. Run the tests with `node --test`.

## Code

| File | What it does |
| --- | --- |
| `js/app.js` | The room, tour, wardrobe and avatar screens, saving |
| `js/sync.js` | The shared file: merging, GitHub |
| `js/editor.js` | The sewing table and the finishing step |
| `js/body.js` | Shapes and poses the body |
| `js/garments.js`, `js/extras.js` | Sew cloth and accessories around the body |
| `js/cuts.js` | Every garment shape |
| `js/catalog.js` | The ready-made pieces and sets: add clothes here |
| `js/textures.js`, `js/stickers.js` | Patterns, tailoring details, stickers, lettering |
| `js/stage.js` | Lighting, fabrics, and putting the figure together |

After changing the catalogue, re-render its pictures with `node tools/build_thumbs.mjs [sheet ...]` (needs Playwright). `tools/build_hair.py` bakes the extra hairstyles and beards; `js/styles.js` lists what is on offer. `tools/build_assets.py` rebuilds the body data from MakeHuman's `data` folder.

See [CREDITS.md](CREDITS.md) for third-party material.
