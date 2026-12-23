import sys, wave, numpy as np
from PIL import Image, ImageDraw
def load(p):
    w = wave.open(p); n = w.getnframes(); sr = w.getframerate(); d = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32768
    return d.mean(axis=1), sr
def spec(x, sr, nfft=2048, hop=441, W=520, H=200, fmin=30, fmax=16000):
    win = np.hanning(nfft); frames = []
    for i in range(0, len(x) - nfft, hop): frames.append(np.abs(np.fft.rfft(x[i:i+nfft] * win)) / (nfft / 4))
    S = 20 * np.log10(np.array(frames).T + 1e-7)
    fr = np.fft.rfftfreq(nfft, 1 / sr)
    ys = np.geomspace(fmin, fmax, H)
    idx = np.clip(np.searchsorted(fr, ys), 0, len(fr) - 1)
    img = S[idx][::-1]
    lo, hi = -105, -28
    v = np.clip((img - lo) / (hi - lo), 0, 1)
    # inferno-ish palette
    stops = np.array([[0,0,4],[40,11,84],[101,21,110],[159,42,99],[212,72,66],[245,125,21],[250,193,39],[252,255,164]], dtype=np.float32)
    pos = np.linspace(0, 1, len(stops))
    rgb = np.stack([np.interp(v, pos, stops[:, c]) for c in range(3)], axis=-1).astype(np.uint8)
    im = Image.fromarray(rgb).resize((W, H), Image.BILINEAR)
    return im
names = sys.argv[2:]
tiles = []
for n in names:
    x, sr = load(f'snd/{n}.wav'); im = spec(x, sr)
    t = Image.new('RGB', (im.width, im.height + 18), (10, 10, 14)); t.paste(im, (0, 18)); ImageDraw.Draw(t).text((4, 3), n + f'  ({len(x)/sr:.1f}s, 30Hz-16kHz log)', fill=(220, 240, 255))
    tiles.append(t)
cols = 2; rows = (len(tiles) + 1) // 2
W = tiles[0].width; H = tiles[0].height
sheet = Image.new('RGB', (W * cols, H * rows), (0, 0, 0))
for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * W, (i // cols) * H))
sheet.save(sys.argv[1]); print('saved', sys.argv[1], sheet.size)
