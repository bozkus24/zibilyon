#!/usr/bin/env python3
"""Ana ekran ikonlarını favicon.png'nin piksel ızgarasından keskin (tam sayı katla) üretir.
favicon.png 192x192: 20x20 mantıksal piksel, her biri 9 px, çevresinde 6 px zemin kenarı.
  apple-touch-icon.png 180x180: 20 x 9 px (kenarsız; iOS köşeleri kendisi yuvarlar)
  icon-512.png        512x512: 20 x 25 px + 6 px zemin kenarı (manifest, "any")
  icon-maskable-512.png 512x512: 20 x 18 px + 76 px zemin kenarı (Android yuvarlak/şekilli maske: çizim %80'lik
                      güvenli dairenin içinde kalır)
Kullanım: python3 tools/ikon_uret.py   (Pillow gerekir)
"""
from pathlib import Path
from PIL import Image

KOK = Path(__file__).resolve().parent.parent
HUCRE, KENAR, N = 9, 6, 20


def main():
    f = Image.open(KOK / 'favicon.png').convert('RGBA')
    assert f.size == (192, 192), f.size
    zemin = f.getpixel((0, 0))
    izgara = [[f.getpixel((KENAR + i * HUCRE + HUCRE // 2, KENAR + j * HUCRE + HUCRE // 2)) for i in range(N)] for j in range(N)]
    # ızgara doğru okundu mu: favicon ızgaradan aynen geri üretilebilmeli
    geri = Image.new('RGBA', (192, 192), zemin)
    for j in range(N):
        for i in range(N):
            geri.paste(izgara[j][i], (KENAR + i * HUCRE, KENAR + j * HUCRE, KENAR + (i + 1) * HUCRE, KENAR + (j + 1) * HUCRE))
    assert geri.tobytes() == f.tobytes(), 'favicon 20x20 ızgaraya oturmuyor'

    def bas(boy, olcek, kenar):
        im = Image.new('RGBA', (boy, boy), zemin)
        for j in range(N):
            for i in range(N):
                im.paste(izgara[j][i], (kenar + i * olcek, kenar + j * olcek, kenar + (i + 1) * olcek, kenar + (j + 1) * olcek))
        return im.convert('RGB')   # zemin opak: saydamlık gerekmez

    bas(180, 9, 0).save(KOK / 'apple-touch-icon.png', optimize=True)
    bas(512, 25, 6).save(KOK / 'icon-512.png', optimize=True)
    bas(512, 18, 76).save(KOK / 'icon-maskable-512.png', optimize=True)
    print('apple-touch-icon.png, icon-512.png ve icon-maskable-512.png yazıldı')


if __name__ == '__main__':
    main()
