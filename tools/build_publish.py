#!/usr/bin/env python3
"""Netlify yayın klasörünü (dist/) kurar: yalnız git'te izlenen statik dosyalar; araç, test, sunucu kodu ve sır girmez.
Güvenlik başlıkları (CSP dahil) netlify.toml'dadır; bu betik başlık dosyası yazmaz.
Kullanım: python3 tools/build_publish.py
"""
from pathlib import Path
import shutil, subprocess

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist'
STATIC = {'.html', '.css', '.js', '.webmanifest', '.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.xml'}
SKIP = {'tools','tests','node_modules','dist','.git','.agents','.codex','src','server','netlify','ortak','yedek','.server-private','.venv'}

def allowed(path):
    if any(part.startswith('.') or part in SKIP for part in path.parts): return False
    if path.name == 'index.src.html': return False
    return path.suffix.lower() in STATIC or path.name in {'robots.txt','OFL-Jersey10.txt'} or (path.parts[0]=='assets' and path.suffix=='.json')

if __name__ == '__main__':
    files=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')
    chosen=[Path(name) for name in files if name and allowed(Path(name))]
    if not Path('index.html') in chosen: raise SystemExit('git\'te izlenen index.html gerekli')
    if OUT.is_symlink(): raise SystemExit('Yayın klasörü sembolik bağ olamaz')
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir()
    for rel in chosen:
        src=ROOT/rel
        if not src.is_file(): continue
        if src.is_symlink() or ROOT.resolve() not in src.resolve().parents: raise SystemExit('Güvensiz dosya: '+str(rel))
        dest=OUT/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dest)
    print('Yayın klasörü hazır:',OUT)
