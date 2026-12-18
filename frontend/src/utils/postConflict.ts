/** 서버가 게시글 동시 수정을 알릴 때 쓰는 message 값 */
export const POST_CONFLICT = "POST_CONFLICT";

export type TPostConflict = {
  revision?: number;
  updatedAt?: string | null;
  lastEditorName?: string | null;
};

/** UPost가 409 POST_CONFLICT로 거절됐으면 서버가 준 정보를, 아니면 null */
export const readPostConflict = (err: any): TPostConflict | null => {
  const res = err?.response;
  if (res?.status !== 409 || res?.data?.message !== POST_CONFLICT) return null;
  return res.data as TPostConflict;
};

const formatSavedAt = (updatedAt?: string | null) => {
  if (!updatedAt) return "";
  const d = new Date(updatedAt);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
};

/** 덮어쓸지 묻는 확인 창 문구 */
export const postConflictMessage = (conflict: TPostConflict) => {
  const who = conflict.lastEditorName
    ? `${conflict.lastEditorName} 님이`
    : "다른 사람이";
  const when = formatSavedAt(conflict.updatedAt);
  return [
    `이 글을 여신 뒤에 ${who}${when ? ` ${when}에` : ""} 먼저 저장했어요.`,
    "",
    "[확인]을 누르면 내 내용으로 덮어써서 상대가 고친 내용은 사라져요.",
    "[취소]를 누르면 저장하지 않아요. 내 내용을 복사해 두고 새로고침하면 상대가 고친 글을 볼 수 있어요.",
  ].join("\n");
};

/** 서버가 양식 응답(시트 행) 동시 수정을 알릴 때 쓰는 message 값 */
export const ROW_CONFLICT = "ROW_CONFLICT";

/** 응답 저장이 409 ROW_CONFLICT로 거절됐는지 */
export const isRowConflict = (err: any) =>
  err?.response?.status === 409 &&
  err?.response?.data?.message === ROW_CONFLICT;

/** 응답을 덮어쓸지 묻는 확인 창 문구 */
export const rowConflictMessage = (updatedAt?: string | null) => {
  const when = formatSavedAt(updatedAt);
  return [
    `이 응답을 여신 뒤에${when ? ` ${when}에` : ""} 다른 곳에서 먼저 저장됐어요.`,
    "다른 창에서 저장했거나, 결재자·관리자가 첨부나 회람을 고쳤을 수 있어요.",
    "",
    "[확인]을 누르면 지금 화면의 내용으로 덮어써서 그 사이 바뀐 내용은 사라져요.",
    "[취소]를 누르면 저장하지 않아요. 새로고침하면 바뀐 내용을 볼 수 있고, 지금 쓴 내용은 이 브라우저에 임시로 남아 있어요.",
  ].join("\n");
};
