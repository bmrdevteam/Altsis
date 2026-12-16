/**
 * 보드 쓰기 도구를 이번 턴에 실을지. deps.boardWork가 false면 싣지 않고,
 * deps.work(routing/rules/intent.js boardWorkFamilies의 갈래 목록)가 있으면 그 갈래가 맞을 때만 싣는다.
 * 둘 다 없으면(시험·평가·스냅숏) 싣는다.
 * @param {{ boardWork?: boolean, work?: string[] }} deps
 * @param {...string} families form | board | approval
 */
export const wantsBoardWork = (deps = {}, ...families) => {
  if (deps.boardWork === false) return false;
  if (!Array.isArray(deps.work)) return true;
  return families.some((family) => deps.work.includes(family));
};

/**
 * 보드 읽기 도구(응답·글 읽기)를 이번 턴에 실을지. 그 갈래를 싣는 턴이거나, 묻기만 하는 턴이라
 * 화면 갈래를 읽기로만 싣는 턴(deps.reads, routing/rules/intent.js pageReadFamilies)이면 싣는다.
 */
export const wantsBoardRead = (deps = {}, ...families) =>
  wantsBoardWork(deps, ...families) || (Array.isArray(deps.reads) && families.some((family) => deps.reads.includes(family)));
