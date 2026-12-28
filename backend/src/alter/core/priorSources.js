/**
 * 이 대화에서 만들고 아직 글에 넣지 않은 발표·시트·홈페이지 초안. 서버가 대화에서 읽어(services/alterCarriedAttachments.js carriedSources)
 * context.priorSources로 싣고, 스킬이 그 초안을 바탕으로 고친다(skills/sourceDrafts.js).
 *
 * 왜: 초안 본문은 대화 기록에 실리지 않아, 「간식을 15,000원으로 바꿔 줘」마다 발표를 처음부터 새로 써 쪽 구성과 그림까지
 * 달라졌다(2026-12-28 chain1 ch-17a).
 */
const SHAPES = Object.freeze({
  deck: ({ pages, edits }) => !edits && Array.isArray(pages) && pages.length > 0,
  sheet: ({ fresh, ops }) => fresh === true && Array.isArray(ops) && ops.length > 0,
  site: ({ site }) => Boolean(site) && typeof site === "object",
});
export const SOURCE_KINDS = Object.freeze(Object.keys(SHAPES));

/** 초안(한 답에 여럿이면 earlier까지)에 담긴 것을 종류마다 하나씩. 열린 것을 고친 할 일(edits)은 초안이 아니라 뺀다. */
export const sourcesIn = (draft) => {
  if (!draft || typeof draft !== "object") return {};
  const all = [...(Array.isArray(draft.earlier) ? draft.earlier : []), draft];
  return Object.fromEntries(all.filter((one) => SHAPES[one?.kind]?.(one)).map(({ earlier: _earlier, ...one }) => [one.kind, one]));
};

/** 이번 턴에 서버가 실어 준 초안들. 없으면 {} */
export const priorSourcesOf = (page) => {
  const found = page?.priorSources;
  return found && typeof found === "object" ? found : {};
};
