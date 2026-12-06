"""Cetak nama model Gemini yang mengandung "flash-lite" atau "embedding". Kunci dari GOOGLE_API_KEY."""
from google import genai

from lingkungan import wajib

KATA_KUNCI = ("flash-lite", "embedding")


def main() -> None:
    wajib("GOOGLE_API_KEY")  # genai.Client() membacanya sendiri dari lingkungan
    client = genai.Client()
    for model in client.models.list():
        nama = model.name or ""
        if any(k in nama for k in KATA_KUNCI):
            print(nama)


if __name__ == "__main__":
    main()
