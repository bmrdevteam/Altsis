/**
 * 문서 카드 없이 답에 바로 쓴 글을 고치는 말. No domain imports.
 * 「점검일이랑 응급실 번호도 넣어 줘. 아직 몰라」에 「안내에 넣지 않겠습니다 … 만들어 드릴까요?」로 끝나거나, 고친 문단만 보여
 * 완성된 글이 어디에도 없었다(2026-12-29 chain1 ch-19c·04b).
 */
const MIN_BODY = 250;
const OPEN_TEXT =
  "앞 답에 바로 써 준 글을 고치는 말입니다. 고친 뒤의 글 전체를 처음부터 끝까지 이번 답에 다시 쓰세요. 바뀐 부분만 보이거나 「빈칸으로 두겠습니다」라고 말로만 하지 않습니다. 넣어 달라는 항목의 값을 모르면 항목 이름과 (추후 확인)을 글 안에 넣습니다. 「만들어 드릴까요?」라고 되묻지 말고, 말하지 않은 문장은 그대로 둡니다.";

const NEW_WORK = "이걸로";
/**
 * @param {{ message: string, history: object[], revises: boolean, openWork: boolean }} turn
 *   revises: 고치거나 더하는 말인가(core/draftEdit.js). openWork: 앞 문서·양식 초안·웹 앱·확인 카드가 따로 있는가.
 */
export const openTextNote = ({ message, history, revises, openWork }) => {
  if (!revises || openWork || String(message || "").includes(NEW_WORK)) return "";
  // 바로 앞 답이 짧아도 그 앞에 쓴 글을 고치는 말일 수 있다(ch-19c: 순서만 다시 적은 231자 뒤에 글이 사라졌다).
  const last = (Array.isArray(history) ? history : []).filter((row) => row?.role === "assistant").slice(-2);
  return last.some((row) => String(row.content || "").trim().length >= MIN_BODY) ? OPEN_TEXT : "";
};
