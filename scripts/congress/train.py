"""Trains the checkability model from rows written by server/congress/worker/features.ts.

    python3 scripts/congress/train.py rows.jsonl server/congress/pipeline/model.json

Needs scikit-learn. Tune only on development months: the held-out sample is
for scoring a finished version and must never be passed here.
"""
import json
import math
import sys
from collections import Counter

import numpy as np
from scipy.sparse import csr_matrix, hstack
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_curve
from sklearn.model_selection import GroupKFold

MIN_DF = 3


def vectorize(rows, vocab, idf):
    data, col, ptr = [], [], [0]
    for row in rows:
        counts = Counter(t for t in row["terms"] if t in vocab)
        values = {t: (1 + math.log(c)) * idf[t] for t, c in counts.items()}
        norm = math.sqrt(sum(v * v for v in values.values())) or 1
        for term, value in values.items():
            col.append(vocab[term])
            data.append(value / norm)
        ptr.append(len(col))
    return csr_matrix((data, col, ptr), shape=(len(rows), len(vocab)))


def fit(rows, names, C):
    df = Counter(t for row in rows for t in set(row["terms"]))
    terms = sorted(t for t, n in df.items() if n >= MIN_DF)
    vocab = {t: i for i, t in enumerate(terms)}
    idf = {t: math.log((1 + len(rows)) / (1 + df[t])) + 1 for t in terms}
    model = LogisticRegression(C=C, max_iter=2000)
    model.fit(matrix(rows, names, vocab, idf), [r["label"] for r in rows])
    return model, vocab, idf


def matrix(rows, names, vocab, idf):
    hand = csr_matrix([[r["features"][n] for n in names] for r in rows])
    return hstack([vectorize(rows, vocab, idf), hand]).tocsr()


def main(source, target):
    rows = [json.loads(line) for line in open(source)]
    names = list(rows[0]["features"])
    y = np.array([r["label"] for r in rows])
    groups = [r["group"] for r in rows]
    best = None
    for C in (0.3, 1, 3, 10):
        out = np.zeros(len(rows))
        for train, test in GroupKFold(5).split(rows, y, groups):
            model, vocab, idf = fit([rows[i] for i in train], names, C)
            held = [rows[i] for i in test]
            out[test] = model.predict_proba(matrix(held, names, vocab, idf))[:, 1]
        precision, recall, cuts = precision_recall_curve(y, out)
        f1 = 2 * precision * recall / np.maximum(precision + recall, 1e-9)
        i = int(np.argmax(f1[:-1]))
        print(f"C={C}: P={precision[i]:.3f} R={recall[i]:.3f} F1={f1[i]:.3f} at {cuts[i]:.3f}")
        if best is None or f1[i] > best[0]:
            best = (f1[i], C, float(cuts[i]))
    _, C, threshold = best
    model, vocab, idf = fit(rows, names, C)
    weights = model.coef_[0]
    json.dump(
        {
            "version": f"lr-{len(rows)}",
            "threshold": round(threshold, 4),
            "intercept": round(float(model.intercept_[0]), 5),
            "terms": {
                t: [round(idf[t], 4), round(float(weights[i]), 4)]
                for t, i in vocab.items()
                if abs(weights[i]) >= 0.02
            },
            "features": {
                n: round(float(weights[len(vocab) + i]), 5)
                for i, n in enumerate(names)
            },
        },
        open(target, "w"),
        ensure_ascii=False,
    )
    print(f"{len(rows)} rows, {y.mean():.3f} checkable, C={C}, threshold={threshold:.3f}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
