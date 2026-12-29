/**
 * 양식 응답(시트 행) 동시 수정 감지.
 *
 * 응답 화면은 불러온 행의 _updatedAt을 baseUpdatedAt으로 보낸다. 행의 _updatedAt은
 * 제출·저장·시트 수정·결재·채점 때마다 바뀌므로, 그사이 다른 곳(다른 창, 결재자, 관리자)에서
 * 저장했으면 덮어쓰지 않고 409로 알린다.
 * baseUpdatedAt을 보내지 않는 호출은 예전처럼 저장하고, force가 true면 덮어쓴다.
 */

export const ROW_CONFLICT = "ROW_CONFLICT";

const toTime = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
};

export const findRowConflict = (row, body) => {
  if (!row || !body || !("baseUpdatedAt" in body) || body.force === true) {
    return null;
  }
  const base = toTime(body.baseUpdatedAt);
  const now = toTime(row._updatedAt);
  if (base === now) return null;
  return { message: ROW_CONFLICT, updatedAt: row._updatedAt || null };
};
