"""Wrap the GLB and textures in classic <script> files so the page works when opened straight from disk.
Textures are re-encoded as WebP to keep the bundle small."""
import base64, json, os, glob, io
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(os.path.dirname(HERE), 'assets')
glb = open(os.path.join(A, 'watch.glb'), 'rb').read()
open(os.path.join(A, 'watch.glb.js'), 'w').write('window.__WATCH_GLB__="' + base64.b64encode(glb).decode() + '";\n')
MAX = {'dial_albedo': 4096, 'guilloche_n': 2048, 'guilloche_r': 1024}
tex, total = {}, 0
for p in sorted(glob.glob(os.path.join(A, 'tex', '*.png'))):
    name = os.path.splitext(os.path.basename(p))[0]
    try:
        im = Image.open(p)
        im = im.convert('L' if im.mode in ('L', 'I;16', 'I') else 'RGB')
    except Exception as e:                      # a file still being written
        print('skip', name, e); continue
    limit = MAX.get(name, 2048 if name.endswith('_n') or name == 'dial_albedo' else 1024)
    if max(im.size) > limit:
        im = im.resize((limit, limit), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=95 if name.endswith('_n') else 90, method=6)
    data = buf.getvalue(); total += len(data)
    tex[name] = 'data:image/webp;base64,' + base64.b64encode(data).decode()
open(os.path.join(A, 'tex.js'), 'w').write('window.__WATCH_TEX__=' + json.dumps(tex) + ';\n')
print('glb', len(glb), 'textures', len(tex), 'webp bytes', total, sorted(tex))
