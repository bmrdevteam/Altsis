type TPerson = { user?: unknown; _id?: unknown; userId?: string; userName?: string };

/**
 * 화면에 보일 로그인 아이디. 학부모 화면에는 남의 아이디 대신 그 사람의 번호가 온다
 * (서버 services/parentWire.js). 번호는 글자가 아니므로 보이지 않는다.
 */
export const shownLoginId = ({ user, _id, userId }: TPerson): string =>
  userId && userId !== String(user ?? _id ?? "") ? userId : "";

/** `이름(아이디)`. 아이디를 보일 수 없으면 이름만. */
export const nameWithLoginId = (person: TPerson, gap = ""): string => {
  const id = shownLoginId(person);
  return id ? `${person.userName}${gap}(${id})` : person.userName || "";
};

/** 응답 행의 제출자 아이디(보일 수 있을 때만). */
export const rowLoginId = (row: { _respondent?: unknown; _respondentId?: string }): string =>
  shownLoginId({ user: row._respondent, userId: row._respondentId });
