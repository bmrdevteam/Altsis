/**
 * 한 턴에 만든 문서 여럿. 초안 자리는 하나라 뒤 문서가 앞 문서를 덮었다: 「가정통신문이랑 회신서 만들어 줘」에 답은 둘을
 * 만들었다고 하는데 화면에는 회신서만 갔다(2026-12-26 실무 측정 of-notice-pack). 앞 문서를 마지막 문서의 earlier에
 * 담으면 저장·다시 열기·기록이 초안 하나와 같은 길로 간다. 웹 앱은 판으로 이어지는 하나라 담지 않는다. No domain imports.
 * 발표·시트·홈페이지도 같다: 「발표 만들고 기록표도 시트로 만들어 줘」에 시트만 남고 발표는 사라졌다(2026-12-27 시험 서버).
 */
export const EARLIER_MAX = 5;

export const isTextDoc = (draft) => draft?.kind === "document" && draft.docType !== "web" && typeof draft.content === "string" && !draft.content.trim().startsWith("<");
const SOURCE_KINDS = new Set(["deck", "sheet", "site"]);
const keeps = (draft) => isTextDoc(draft) || SOURCE_KINDS.has(draft?.kind);
const sameTitle = (a, b) => a?.kind === b?.kind && String(a?.title || "").replace(/\s+/g, "") === String(b?.title || "").replace(/\s+/g, "");
/** 제목 줄만 다르고 본문이 같은 글: 제목을 고쳐 다시 낸 것이다. 같은 읽기 자료가 카드 둘로 나갔다(2026-12-28 fix3323b tc-lesson-levels). */
const bodyOf = (doc) => (isTextDoc(doc) ? doc.content.replace(/^\s*#\s.*$/m, "").replace(/\s+/g, "") : "");
const sameBody = (a, b) => bodyOf(a) !== "" && bodyOf(a) === bodyOf(b);
const bare = ({ earlier, ...draft }) => draft;

/** 이 턴의 앞 초안(prior)을 품은 새 초안. 같은 제목이면 고친 것이라 바꾼다. */
export const withEarlier = (prior, next) => {
  if (!keeps(prior) || !keeps(next)) return next;
  const earlier = [...(prior.earlier || []), bare(prior)].filter((doc) => !sameTitle(doc, next) && !sameBody(doc, next)).slice(-EARLIER_MAX);
  return earlier.length ? { ...next, earlier } : next;
};

/** 앞서 만든 문서들(없으면 빈 배열). */
export const earlierDocs = (draft) => (Array.isArray(draft?.earlier) ? draft.earlier : []);

/** 앞 문서까지 같은 손질을 한다. 앞의 발표·시트·홈페이지는 글이 아니라 그대로 둔다. */
export const mapDocs = (draft, fix) => {
  const fixed = fix(draft);
  return earlierDocs(draft).length ? { ...fixed, earlier: earlierDocs(draft).map((one) => (isTextDoc(one) ? fix(one) : one)) } : fixed;
};

/** 이번 턴에 만든 글 문서들(앞 문서부터). 발표·시트·홈페이지·웹 문서는 뺀다. */
export const textDocs = (draft) => [...earlierDocs(draft), ...(draft ? [bare(draft)] : [])].filter(isTextDoc);

/** 여러 가지를 부탁한 말에서 이번에 쓸 한 편. others에는 함께 만드는 활동도 든다. */
export const partNote = ({ name, others }, said) => `[교사가 한 말]
${said}

[이번에 쓸 문서]
교사는 여러 가지를 부탁했습니다. 이번에는 「${name}」 한 편만 씁니다. ${others.map((one) => `「${one}」`).join(", ")}은(는) 따로 쓰고 있으니 그 내용을 여기 넣거나 빠졌다고 말하지 않습니다. 날짜·시각·장소·수·이름은 교사가 한 말과 앞 대화에 있는 그대로 적어 다른 문서와 어긋나지 않게 하고, 거기 없는 값은 정하지 않습니다. 교사가 함께 물은 셈이나 물음은 따로 답하니, 문서에도 교사에게 할 말에도 적지 않습니다.`;
