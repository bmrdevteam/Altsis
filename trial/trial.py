"""규칙 라우터와 임베딩 모델 + 로지스틱 회귀를 견준다. 학습은 dev 세트, 시험은 처음 보는 문장(new.json)."""
import json, sys, time, resource
import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

name, prefix = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "")
load = lambda f: json.load(open(f"trial/{f}.json"))
dev, new, rules = load("dev"), load("new"), load("rules")
as_list = lambda v: v if isinstance(v, list) else [v]
FAMS = sorted({f for c in dev + new for f in c["expect"]["families"]})
SKILLS = sorted({as_list(c["expect"]["skill"])[0] for c in dev + new})

def text(c):
    said = " / ".join(h["content"][:200] for h in c.get("history", []) if h["role"] == "user")
    return prefix + (f"[화면 {c['pageType']}] " if c.get("pageType") else "") + (f"(앞말: {said}) " if said else "") + c["message"][:600]

model = SentenceTransformer(name, device="cpu")
def embed(cases): return model.encode([text(c) for c in cases], normalize_embeddings=True, batch_size=8)
X_dev, X_new = embed(dev), embed(new)
model.encode([text(new[0])]); t = time.time()
for c in new[:40]: model.encode([text(c)])
ms = (time.time() - t) / 40 * 1000

def fit(X, cases):
    fam = {}
    for f in FAMS:
        y = np.array([f in c["expect"]["families"] for c in cases])
        fam[f] = LogisticRegression(C=30, class_weight="balanced", max_iter=3000).fit(X, y) if y.any() and not y.all() else None
    sk = LogisticRegression(C=30, max_iter=3000).fit(X, [as_list(c["expect"]["skill"])[0] for c in cases])
    return fam, sk
def probs(m, X):
    fam, sk = m
    return np.stack([fam[f].predict_proba(X)[:, 1] if fam[f] else np.zeros(len(X)) for f in FAMS], 1), sk.predict(X)
def cv(X, cases, groups):
    P, S = np.zeros((len(cases), len(FAMS))), np.empty(len(cases), dtype=object)
    for tr, te in GroupKFold(5).split(X, groups=groups):
        P[te], S[te] = probs(fit(X[tr], [cases[i] for i in tr]), X[te])
    return P, S
def score(cases, fams, skills):
    miss = [any(f not in g for f in c["expect"]["families"]) for c, g in zip(cases, fams)]
    extra = [len([f for f in g if f not in c["expect"]["families"]]) for c, g in zip(cases, fams)]
    ok = [s in as_list(c["expect"]["skill"]) for c, s in zip(cases, skills)]
    wrong = [s not in ("agent", "document-review") and s not in as_list(c["expect"]["skill"]) for c, s in zip(cases, skills)]
    return f"필요한 업무 놓침 {np.mean(miss):.3f} ({sum(miss)}건) · 더 연 업무 {np.mean(extra):.2f} · 스킬 맞음 {np.mean(ok):.3f} · 잘못된 쓰기 {sum(wrong)}"
opened = lambda P, th: [[f for f, p in zip(FAMS, row) if p >= th] for row in P]
RF = lambda cs: [rules[c["id"]]["families"] for c in cs]
RS = lambda cs: [rules[c["id"]]["skill"] for c in cs]
union = lambda a, b: [sorted(set(x) | set(y)) for x, y in zip(a, b)]

print(f"# {name}")
dim = X_dev.shape[1]; params = sum(p.numel() for p in model.parameters()) / 1e6
print(f"크기 {params:.0f}M · 벡터 {dim} · 한 문장 {ms:.0f}ms(CPU) · 최대 메모리 {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024:.0f}MB")
g_dev = [c["group"] for c in dev]
P_cv, S_cv = cv(X_dev, dev, g_dev)
# 문턱은 dev 교차검증에서만 고른다: 규칙보다 많이 열지 않으면서 가장 적게 놓치는 값
r_extra = np.mean([len([f for f in g if f not in c["expect"]["families"]]) for c, g in zip(dev, RF(dev))])
cand = []
for th in np.arange(0.05, 0.96, 0.05):
    o = opened(P_cv, th)
    miss = np.mean([any(f not in g for f in c["expect"]["families"]) for c, g in zip(dev, o)])
    extra = np.mean([len([f for f in g if f not in c["expect"]["families"]]) for c, g in zip(dev, o)])
    if extra <= r_extra: cand.append((miss, extra, th))
th = min(cand)[2]
print(f"문턱 {th:.2f}")
P_new, S_new = probs(fit(X_dev, dev), X_new)
allc, X_all = dev + new, np.vstack([X_dev, X_new])
P_all, S_all = cv(X_all, allc, g_dev + [c["id"] for c in new])
n = len(dev)
for label, cases, P, S in [("dev(교차검증)", dev, P_cv, S_cv)] + [
    (f"new·{k} ({w})", [c for c in new if c["kind"] == k], PP[[i for i, c in enumerate(new) if c["kind"] == k]], SS[[i for i, c in enumerate(new) if c["kind"] == k]])
    for w, PP, SS in [("dev로만 학습", P_new, S_new), ("새 문장도 학습에 더함", P_all[n:], S_all[n:])] for k in ("plain", "loose")]:
    o = opened(P, th)
    print(f"\n## {label} {len(cases)}건")
    print("규칙      ", score(cases, RF(cases), RS(cases)))
    print("모델      ", score(cases, o, S))
    print("규칙+모델 ", score(cases, union(RF(cases), o), RS(cases)))
