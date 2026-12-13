"""Hızlı gün akışı: tek LLM koşusu, birleşen katalog ve takvime gün ekleme (ağ gerektirmez)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from zibilyon_veri.hat import Hat
from zibilyon_veri.takvim import gun_ekle


def _aday(n):
    return {"ad": n, "n": n, "takma": [], "baslik": None, "dil": None, "es_sesli": True, "cok_kelimeli": False, "kaynak": ["llm"]}


def test_tek_llm_kosusu_sinyal_verir_kararsiz_olcmez(tmp_path):
    h = Hat(tmp_path)
    s = {"id": "t-01", "metin": "Bir şey söyle", "tip": "cins"}
    h._yaz("cikti/t-01.adaylar.json", {"id": "t-01", "adaylar": [_aday("elma"), _aday("armut")]})
    h._yaz("ham/llm/t-01.yanit.0.json", {"cevaplar": {"elma": 30, "armut": 0}, "diger": 70})
    v = {a["n"]: a for a in h.sinyal(s)["adaylar"]}
    assert v["elma"]["sinyal"]["llm"] == 30 and v["armut"]["sinyal"]["llm"] == 0
    assert v["elma"]["kararsiz"] is False
    # iki koşu: medyan (ortalama) ve kararsızlık ölçülür
    h._yaz("ham/llm/t-01.yanit.1.json", {"cevaplar": {"elma": 10, "armut": 8}, "diger": 82})
    v = {a["n"]: a for a in h.sinyal(s)["adaylar"]}
    assert v["elma"]["sinyal"]["llm"] == 20 and v["elma"]["kararsiz"] is True and v["armut"]["kararsiz"] is True


def test_katalog_oteki_sorulari_korur(tmp_path):
    h = Hat(tmp_path)
    h._yaz("cikti/katalog.json", {"surum": 1, "sorular": {"eski": {"metin": "x"}}, "rapor": {"eski": {"cevap": 3}}})
    kat = h.katalog([{"id": "cikisiz", "metin": "Bir şey söyle", "tip": "cins"}])
    assert kat["sorular"] == {"eski": {"metin": "x"}} and kat["rapor"] == {"eski": {"cevap": 3}}
    assert h.katalog([], birlestir=False)["sorular"] == {}


def _katalog(h, tipler):
    h._yaz("cikti/katalog.json", {"surum": 1, "rapor": {},
                                  "sorular": {f"q{i}": {"tip": t} for i, t in enumerate(tipler)}})


def test_gun_ekle_bosluksuz_sira_ve_uyarilar(tmp_path):
    h = Hat(tmp_path)
    _katalog(h, ["cins", "cins", "ozel", "ozel", "kapali", "cins", "ozel", "kapali", "kapali"])
    h._yaz("cikti/takvim.json", {"baslangic": "2026-12-11", "gunler": [
        {"tarih": "2026-12-11", "sorular": ["q0", "q1", "q2", "q3", "q4", "q5", "q6"]}], "ihlaller": []})
    with pytest.raises(SystemExit, match="sıradaki gün 2026-12-12"):
        gun_ekle(h, "2026-12-13", [f"q{i}" for i in range(7)])
    with pytest.raises(SystemExit, match="7 farklı soru"):
        gun_ekle(h, "2026-12-12", ["q0"] * 7)
    with pytest.raises(SystemExit, match="Katalogda olmayan"):
        gun_ekle(h, "2026-12-12", ["q0", "q1", "q2", "q3", "q4", "q5", "yok"])
    u = gun_ekle(h, "2026-12-12", ["q2", "q3", "q4", "q5", "q6", "q7", "q8"])
    assert any("2026-12-11" in x for x in u) and any("tip karışımı" in x for x in u)
    t = h._json("cikti/takvim.json")
    assert [g["tarih"] for g in t["gunler"]] == ["2026-12-11", "2026-12-12"]
    # aynı gün yeniden yazılabilir (ikinci deneme), takvim uzamaz
    gun_ekle(h, "2026-12-12", ["q0", "q1", "q2", "q3", "q4", "q5", "q6"])
    assert len(h._json("cikti/takvim.json")["gunler"]) == 2
