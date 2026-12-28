/**
 * 화면이 앞 답 뒤에 붙이는 기록 줄: 카드 결과(「[확인 카드: …]」)와 되묻기 보기(「[보인 보기] …」). No domain imports.
 * 되묻기와 함께 만든 문서는 본문 바로 아래에 보기 줄이 붙어, 다음 턴에 고친 문서 끝에 「[보인 보기] 취침 22:30 / …」가 남았다(2026-12-28 chain1 셋).
 */
export const TAG_HEAD = "[확인 카드";
export const ASK_TAG_HEAD = "[보인 보기]";

/** 문서 본문 끝에 붙은 기록 줄을 뗀다. 본문 가운데의 줄은 건드리지 않는다. */
export const withoutTailTags = (content) => {
  const lines = String(content || "").trimEnd().split("\n");
  const isTag = (line) => !line.trim() || [TAG_HEAD, ASK_TAG_HEAD].some((head) => line.trim().startsWith(head));
  while (lines.length && isTag(lines[lines.length - 1])) lines.pop();
  return lines.join("\n");
};
