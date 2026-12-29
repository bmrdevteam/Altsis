/**
 * 지금 연 화면의 보드·활동·글 id. 에이전트 턴에도 싣는다(#1261).
 *
 * 에이전트 갈래는 활동 편집 화면에서만 boardId·formId를 보냈다. 보드 문서·활동 탭에서
 * 「이 보드」를 묻거나 옮길 보드 후보를 물으면 서버가 지금 보드를 몰라 후보에 지금 보드를 넣었다.
 * 권한은 서버가 다시 본다. 빈 값은 싣지 않는다.
 */
type TScreenIdSource = {
  boardId?: string;
  boardName?: string;
  formId?: string;
  postId?: string;
} | null | undefined;

const KEYS = ["boardId", "boardName", "formId", "postId"] as const;

export const screenIds = (page: TScreenIdSource): Partial<Record<(typeof KEYS)[number], string>> => {
  const out: Partial<Record<(typeof KEYS)[number], string>> = {};
  for (const key of KEYS) {
    const value = page?.[key];
    if (value) out[key] = String(value);
  }
  return out;
};
