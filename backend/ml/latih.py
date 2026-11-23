"""Melatih model klasifikasi niat pertanyaan (TF-IDF + Logistic Regression) dan mengekspornya ke JSON.

Jalankan dari folder backend:   python ml/latih.py

Keluaran (folder ml/):
  model.json         model akhir (dilatih dari SELURUH data) yang dipakai backend
  model_latih.json   model yang dilatih hanya dari data latih 80% (untuk evaluasi tanpa kebocoran data)
  uji.csv            data uji 20% yang tidak dipakai melatih model_latih.json
  metrik.json        hasil evaluasi (validasi silang, data uji, perbandingan algoritma)

Tokenisasi dibuat sederhana (huruf kecil, hanya a-z dan 0-9) supaya persis sama dengan implementasi di
backend/src/ai/klasifikasi.ts, sehingga prediksi di Node identik dengan scikit-learn.
"""
import csv
import json
import re
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

from dataset import NAMA_KELAS, baris

FOLDER = Path(__file__).parent
SEED = 42


def tokenisasi(teks: str):
    return [t for t in re.findall(r"[a-z0-9]+", teks.lower()) if len(t) >= 2]


def vektorisasi():
    # sublinear_tf: bobot 1 + log(tf); bigram menangkap frasa seperti "kata sandi" atau "lokasi lapak"
    return TfidfVectorizer(tokenizer=tokenisasi, lowercase=False, token_pattern=None, ngram_range=(1, 2), sublinear_tf=True)


def pipeline(klasifikasi):
    return make_pipeline(vektorisasi(), klasifikasi)


def ekspor(model, jalur: Path):
    vek, lr = model.steps[0][1], model.steps[1][1]
    data = {
        "versi": 1,
        "jenis": "tfidf-logistic-regression",
        "kelas": [int(c) for c in lr.classes_],
        "nama": {str(k): v for k, v in NAMA_KELAS.items()},
        "kosakata": {t: int(i) for t, i in vek.vocabulary_.items()},
        "idf": [round(float(x), 6) for x in vek.idf_],
        "bobot": [[round(float(w), 5) for w in baris_] for baris_ in lr.coef_],
        "bias": [round(float(b), 5) for b in lr.intercept_],
    }
    jalur.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return len(data["kosakata"])


def main():
    data = baris()
    teks = [t for t, _ in data]
    label = np.array([l for _, l in data])
    print(f"Dataset: {len(data)} contoh, {len(set(label))} kelas")
    for k in sorted(set(label)):
        print(f"  kelas {k:>2} {NAMA_KELAS[k]:<24} {int((label == k).sum())} contoh")

    # ---- 1) Perbandingan algoritma dengan validasi silang berlapis (5 lipatan) ----
    kandidat = {
        "Naive Bayes (Multinomial)": MultinomialNB(alpha=0.3),
        "Linear SVM": LinearSVC(C=1.0),
        "Logistic Regression": LogisticRegression(C=10, max_iter=2000),
    }
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    perbandingan = {}
    print("\nValidasi silang 5-lipatan:")
    for nama, clf in kandidat.items():
        pred = cross_val_predict(pipeline(clf), teks, label, cv=skf)
        perbandingan[nama] = {"akurasi": round(accuracy_score(label, pred), 4), "f1_makro": round(f1_score(label, pred, average="macro"), 4)}
        print(f"  {nama:<28} akurasi {perbandingan[nama]['akurasi']:.3f}   F1-makro {perbandingan[nama]['f1_makro']:.3f}")

    # ---- 2) Pembagian latih/uji 80/20 (model_latih.json dipakai untuk evaluasi di backend) ----
    idx = np.arange(len(data))
    i_latih, i_uji = train_test_split(idx, test_size=0.2, stratify=label, random_state=SEED)
    clf_latih = pipeline(LogisticRegression(C=10, max_iter=2000)).fit([teks[i] for i in i_latih], label[i_latih])
    pred_uji = clf_latih.predict([teks[i] for i in i_uji])
    akurasi_uji = accuracy_score(label[i_uji], pred_uji)
    f1_uji = f1_score(label[i_uji], pred_uji, average="macro")
    kelas = sorted(int(k) for k in set(label))
    print(f"\nData uji 20% ({len(i_uji)} contoh): akurasi {akurasi_uji:.3f}, F1-makro {f1_uji:.3f}")
    print(classification_report(label[i_uji], pred_uji, labels=kelas, target_names=[NAMA_KELAS[k] for k in kelas], zero_division=0))
    cm = confusion_matrix(label[i_uji], pred_uji, labels=kelas)

    with open(FOLDER / "uji.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["teks", "label"])
        for i in i_uji:
            w.writerow([teks[i], int(label[i])])
    ekspor(clf_latih, FOLDER / "model_latih.json")

    # ---- 3) Model akhir dari seluruh data ----
    akhir = pipeline(LogisticRegression(C=10, max_iter=2000)).fit(teks, label)
    ukuran_kosakata = ekspor(akhir, FOLDER / "model.json")
    print(f"Model akhir diekspor: {ukuran_kosakata} fitur (unigram + bigram) -> ml/model.json")

    metrik = {
        "jumlah_data": len(data),
        "jumlah_kelas": len(kelas),
        "jumlah_per_kelas": {NAMA_KELAS[k]: int((label == k).sum()) for k in kelas},
        "ukuran_kosakata": ukuran_kosakata,
        "validasi_silang_5": perbandingan,
        "model_terpilih": "Logistic Regression",
        "uji_20_persen": {"jumlah": int(len(i_uji)), "akurasi": round(float(akurasi_uji), 4), "f1_makro": round(float(f1_uji), 4)},
        "confusion_matrix": {"kelas": kelas, "nilai": cm.tolist()},
    }
    (FOLDER / "metrik.json").write_text(json.dumps(metrik, ensure_ascii=False, indent=2), encoding="utf-8")

    # dataset dalam CSV agar mudah dibuka di Excel
    with open(FOLDER / "dataset.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["teks", "label", "kelas"])
        for t, l in data:
            w.writerow([t, l, NAMA_KELAS[l]])


if __name__ == "__main__":
    main()
