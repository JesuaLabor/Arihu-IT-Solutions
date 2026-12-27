"""Turn the renders into the web files. usage: export.py <renders dir> <assets dir>"""
import sys, subprocess, numpy as np, os
from PIL import Image
src, dst = sys.argv[1:3]
os.makedirs(f'{dst}/sign', exist_ok=True); os.makedirs(f'{dst}/services', exist_ok=True)
# The still poster shows the light at rest. Keep in step with the rest position and room light in frontend/src/components/Sign.tsx
# and the lime strength in frontend/src/signLight.ts.
REST = dict(land=dict(amb=.8, lime=.9, k2=.5, k3=.5), port=dict(amb=.8, lime=.9, k1=.5, k3=.5))
def png8(p): 
    o = p.replace('.png', '.8.png'); subprocess.run(['magick', p, '-depth', '8', o], check=True); return o
def lin(a): return np.where(a <= .04045, a/12.92, ((a+.055)/1.055)**2.4)
def enc(x): return np.where(x <= .0031308, x*12.92, 1.055*np.clip(x, 0, 1)**(1/2.4)-.055)
def webp(img, out, quality=90): img.save(out, 'WEBP', quality=quality, method=6); print(f'{os.path.getsize(out)//1024:5d} KB  {img.size}  {out.split("/")[-1]}')
for shot, keys in (('land', ['k1', 'k2', 'k3', 'k4', 'k5']), ('port', ['k1', 'k3', 'k5'])):
    if not all(os.path.exists(f'{src}/{shot}-{n}.png') for n in ['amb', 'lime', 'height']+keys): print(shot, 'incomplete, skipped'); continue
    P = {}
    for n in ['amb', 'lime']+keys:
        im = Image.open(png8(f'{src}/{shot}-{n}.png')).convert('RGB'); webp(im, f'{dst}/sign/{shot}-{n}.webp'); P[n] = lin(np.asarray(im).astype(float)/255)
    webp(Image.open(png8(f'{src}/{shot}-height.png')).convert('L').convert('RGB'), f'{dst}/sign/{shot}-height.webp', 70)
    x = sum(P[k]*v for k, v in REST[shot].items()); rng = np.random.default_rng(1); y = enc(np.clip(x, 0, 1))*255+rng.uniform(-.5, .5, x.shape)
    webp(Image.fromarray(np.clip(y, 0, 255).round().astype('uint8')), f'{dst}/sign/{shot}-poster.webp')
def fade(im):
    # The shadow is soft and wide, so it reaches the frame and would show as a box on the page. Fade only the shadow, never the object.
    a = np.asarray(im).astype(float); h, w = a.shape[:2]; al = a[..., 3]/255
    s = lambda t: np.clip(t, 0, 1)**2*(3-2*np.clip(t, 0, 1))
    x = np.minimum(np.arange(w), np.arange(w)[::-1])/w; y = np.minimum(np.arange(h), np.arange(h)[::-1])/h
    m = s(x/.2)[None, :]*s(y/.16)[:, None]; solid = s((al-.8)/.18)
    a[..., 3] = 255*al*(solid+(1-solid)*m); return Image.fromarray(a.round().astype('uint8'), 'RGBA')
for k in ('managed_it', 'cloud', 'software', 'cybersecurity', 'tabulation'):
    p = f'{src}/item-{k}.png'
    if os.path.exists(p): webp(fade(Image.open(png8(p)).convert('RGBA')), f'{dst}/services/{k}.webp', 84)
