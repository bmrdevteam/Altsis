/**
 * 답에서 모델이 제 실수로 부른 호출을 이야기하는 문장을 뺀다. No domain imports.
 *
 * 「댓글 도구를 실수로 한 번 호출했는데 입력 오류로 실패해서 …」, 「뒤의 오류는 제가 보낸 빈 호출 때문이었습니다」
 * (2026-12-28 chain2 ch-11c·ch-07a, teacher23 tc-test-pair): 결과에 아무 영향이 없는 일이라 사용자에게는 걱정거리만 된다.
 * 부탁한 일을 하려다 실패했다는 말은 빼지 않는다. 그래서 실수·빈 호출이라고 스스로 밝힌 문장만 본다.
 */
const CALL = "호출";
const SLIP = "실수로";
const EMPTY_CALL = "빈 호출";
const EMPTY_BODY = "빈 내용";
const isInnerTalk = (sentence) => sentence.includes(CALL) && (sentence.includes(SLIP) || sentence.includes(EMPTY_CALL) || sentence.includes(EMPTY_BODY));

/** request: 이번 말. 사용자가 호출을 말한 대화(프로그래밍 수업)는 그대로 둔다. 남는 글이 없으면 그대로 둔다. */
export const withoutInnerTalk = (text, request = "") => {
  const raw = String(text || "");
  if (!raw.includes(CALL) || String(request).includes(CALL)) return raw;
  const kept = raw
    .split("\n")
    .map((line) => (line.includes(CALL) ? line.split(/(?<=[.!?。])\s+/).filter((one) => !isInnerTalk(one)).join(" ") : line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return kept || raw;
};
