/**
 * 한 턴에 만든 문서 여럿. 초안 자리는 하나라 뒤 문서가 앞 문서를 덮었다: 「가정통신문이랑 회신서 만들어 줘」에 답은 둘을
 * 만들었다고 하는데 화면에는 회신서만 갔다(2026-12-26 실무 측정 of-notice-pack). 앞 문서를 마지막 문서의 earlier에
 * 담으면 저장·다시 열기·기록이 초안 하나와 같은 길로 간다. 웹 앱은 판으로 이어지는 하나라 담지 않는다. No domain imports.
 * 발표·시트·홈페이지도 같다: 「발표 만들고 기록표도 시트로 만들어 줘」에 시트만 남고 발표는 사라졌다(2026-12-27 시험 서버).
 */
export const EARLIER_MAX = 5;

const isTextDoc = (draft) => draft?.kind === "document" && draft.docType !== "web" && typeof draft.content === "string" && !draft.content.trim().startsWith("<");
const SOURCE_KINDS = new Set(["deck", "sheet", "site"]);
const keeps = (draft) => isTextDoc(draft) || SOURCE_KINDS.has(draft?.kind);
const sameTitle = (a, b) => a?.kind === b?.kind && String(a?.title || "").replace(/\s+/g, "") === String(b?.title || "").replace(/\s+/g, "");
/** 제목 줄만 다르고 본문이 같은 글: 제목을 고쳐 다시 낸 것이다. 같은 읽기 자료가 카드 둘로 나갔다(2026-12-28 fix3323b tc-lesson-levels). */
const bodyOf = (doc) => (isTextDoc(doc) ? doc.content.replace(/^\s*#\s.*$/m, "").replace(/\s+/g, "") : "");
const sameBody = (a, b) => bodyOf(a) !== "" && bodyOf(a) === bodyOf(b);
/**
 * 앞 글의 본문 제목이 새 글의 이름이면, 이름을 잘못 붙였던 것을 고쳐 다시 낸 것이다. 「… 계획」이라는 이름에 본문은 「# … 안내」였던 글을
 * 「… 안내」로 다시 써, 거의 같은 카드 둘이 나가고 답은 하나만 말했다(2026-12-28 chain2 ch-22d).
 * 앞 이름이 새 이름을 다 품고 있으면(「활동지 학생용」과 「활동지」) 짝이 되는 두 문서일 수 있어 둘 다 둔다.
 */
const headingOf = (doc) => (isTextDoc(doc) ? { title: doc.content.match(/^\s*#[ \t]+(.+)$/m)?.[1].replace(/[*_`]/g, "") } : null);
const newWord = (old, next) => String(next.title || "").split(/\s+/).some((word) => !String(old.title || "").includes(word));
const renamed = (old, next) => Boolean(headingOf(old)?.title) && isTextDoc(next) && sameTitle(headingOf(old), { title: next.title }) && sameTitle(headingOf(next), headingOf(old)) && newWord(old, next);
const bare = ({ earlier, ...draft }) => draft;

/** 이 턴의 앞 초안(prior)을 품은 새 초안. 같은 제목이면 고친 것이라 바꾼다. */
export const withEarlier = (prior, next) => {
  if (!keeps(prior) || !keeps(next)) return next;
  const earlier = [...(prior.earlier || []), bare(prior)].filter((doc) => !sameTitle(doc, next) && !sameBody(doc, next) && !renamed(doc, next)).slice(-EARLIER_MAX);
  return earlier.length ? { ...next, earlier } : next;
};

/** 앞서 만든 문서들(없으면 빈 배열). */
export const earlierDocs = (draft) => (Array.isArray(draft?.earlier) ? draft.earlier : []);

/** 앞 문서까지 같은 손질을 한다. 앞의 발표·시트·홈페이지는 글이 아니라 그대로 둔다. */
export const mapDocs = (draft, fix) => {
  const fixed = fix(draft);
  return earlierDocs(draft).length ? { ...fixed, earlier: earlierDocs(draft).map((one) => (isTextDoc(one) ? fix(one) : one)) } : fixed;
};
