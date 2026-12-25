# Pocket Watch Teardown

A scroll-driven teardown of a Swiss pocket watch: an ETA/Unitas 6497-1 movement in a gold Lépine case, modelled part by part in Blender and taken apart in the browser with three.js and anime.js v5.

The movement runs at its real gear ratios (18,000 beats an hour, the centre wheel once an hour, the fourth wheel once a minute), and the hands show your local time. Scrolling plays one timeline through ten chapters, from the bezel and dial coming off to an exploded view of every part, and ends on a macro shot of the engraving "TIME TICKS DOWN" on the train bridge. Scrolling back up reassembles it.

## Run it

Open `index.html` in a browser. The model and textures are bundled into `assets/*.js`, so it works straight from disk, but it needs an internet connection for three.js, anime.js and the fonts (loaded from CDNs).

## Structure

| Path | What it is |
|---|---|
| `index.html` | The page: renderer, materials, ink overlay, scroll timeline, captions |
| `blender/build_watch.py` | Builds every part in Blender and exports `assets/watch.glb` |
| `tools/make_textures.py` | Generates the dial artwork and the machined finishes (Geneva stripes, perlage, sunburst, guilloché) |
| `tools/pack_assets.py` | Wraps the GLB and textures into `assets/watch.glb.js` and `assets/tex.js` |
| `assets/` | Model, textures, fonts (OFL licences included) |
| `index-v1.html`, `index-v2.html` | Earlier stylised versions (toon, ink line-art) |

## Rebuild the model

```
blender -b --factory-startup --python blender/build_watch.py
python tools/pack_assets.py
```

Blender 5.3 with `shapely` installed in its Python. Textures regenerate with `python tools/make_textures.py` (numpy, Pillow).

## Notes

Part layout comes from ETA's public technical communication for the 6497-1. Tooth counts are standard values chosen to reproduce the real ratios, not ETA data. The pallet-stone engagement is animated, not simulated.
