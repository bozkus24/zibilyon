"""`gun` komutunun kısa özeti: her soru için birkaç satır (büyük çıktı dosyalarını okumadan karar verilsin diye).

Çıktı cevap adları içerir; yalnız terminale yazılır, hiçbir dosyaya ya da repoya girmez.
"""
from __future__ import annotations

from .hat import KATMANLAR, KATMAN_AD, LLM_KOSU

ILK = 10


def ozet(h, sorular: list[dict], sira: list[str] | None = None) -> str:
    kat = h._json("cikti/katalog.json") or {"rapor": {}}
    by_id = {s["id"]: s for s in sorular}
    satir = []
    for sid in (sira or list(by_id)):
        s = by_id[sid]
        v = h._json(f"cikti/{sid}.json")
        if not v:
            satir.append(f"{sid}: çıktı yok (harman çalışmadı)")
            continue
        aday = sorted((a for a in v["adaylar"] if a.get("katman") and not a.get("silindi")),
                      key=lambda a: (a.get("sira") or 10 ** 6, a["n"]))
        say = {t: sum(a["katman"] == t for a in aday) for t in KATMANLAR}
        dagilim = " / ".join(f"{KATMAN_AD[t].lower()} {say[t]}" for t in KATMANLAR if say[t])
        kosu = v.get("llm_kosu", 0)
        satir.append(f"── {sid} [{s['tip']}] {s['metin']}")
        satir.append(f"   {len(aday)} cevap · {dagilim} · LLM koşu {kosu}/{LLM_KOSU} · {v.get('goruntu_kaynagi') or 'görüntülenme yok'}")
        satir.append("   ilk: " + ", ".join(f"{a['ad']} ({KATMAN_AD[a['katman']].lower()})" for a in aday[:ILK]))
        uyari = []
        # Kalite koruması: veri sinyali zayıf (adayların çoğu yalnız LLM kaynaklı) ve tek koşu varsa sıralama
        # tek bir tahmine dayanır; böyle sorular için 3 koşu önerilir.
        yalniz_llm = sum(1 for a in aday if set(a.get("kaynak", [])) <= {"llm"})
        if aday and kosu < LLM_KOSU and yalniz_llm / len(aday) > .5:
            uyari.append(f"adayların %{round(100 * yalniz_llm / len(aday))}'i yalnız LLM kaynaklı ve {kosu} koşu var: 3 koşu önerilir")
        if kosu == 0:
            uyari.append("LLM koşusu yok: sıralama yalnız veri sinyallerinden")
        kararsiz = sum(1 for a in aday if a.get("kararsiz"))
        if kararsiz:
            uyari.append(f"{kararsiz} cevapta LLM koşuları uyuşmuyor")
        r = kat["rapor"].get(sid, {})
        if r.get("elmas_tavan"):
            uyari.append(f"{len(r['elmas_tavan'])} Elmas onay bekliyor (onaysızlar Altın'da)")
        if r.get("belirsiz_anahtar"):
            uyari.append(f"{len(r['belirsiz_anahtar'])} belirsiz eşleşme anahtarı: {', '.join(r['belirsiz_anahtar'][:5])}")
        for u in v.get("llm_uyari", [])[:2]:
            uyari.append(u)
        if r.get("cevher_oneri"):
            uyari.append(f"Zibilyonda bir önerisi (yalnız öneri, editör seçer): {r['cevher_oneri']}")
        satir += [f"   ! {u}" for u in uyari]
    return "\n".join(satir)
