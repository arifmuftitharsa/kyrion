import pytest

from kyrion_asisten.sapaan import adalah_sapaan


@pytest.mark.parametrize(
    "teks",
    [
        "Halo",
        "halo kak!",
        "Hai",
        "Selamat pagi",
        "Assalamualaikum",
        "Assalamu'alaikum wr. wb.",
        "Assalamualaikum warahmatullahi wabarakatuh",
        "tes",
        "makasih ya",
        "Terima kasih banyak",
        "kamu siapa?",
        "Siapa kamu",
    ],
)
def test_sapaan_dikenali(teks):
    assert adalah_sapaan(teks)


@pytest.mark.parametrize(
    "teks",
    [
        "Halo, berapa SKS maksimal?",
        "Selamat pagi, kapan UAS?",
        "UAS",
        "DO",
        "PEM",
        "tes masuk",
        "siapa yang menandatangani ijazah",
        "...",
    ],
)
def test_pertanyaan_diteruskan(teks):
    assert not adalah_sapaan(teks)
