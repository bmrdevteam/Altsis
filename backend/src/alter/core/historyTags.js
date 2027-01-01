/**
 * 화면이 앞 답 뒤에 붙이는 기록 줄: 카드 결과(「[확인 카드: …]」)와 되묻기 보기(「[보인 보기] …」). No domain imports.
 * 되묻기와 함께 만든 문서는 본문 바로 아래에 보기 줄이 붙어, 다음 턴에 고친 문서 끝에 「[보인 보기] 취침 22:30 / …」가 남았다(2026-12-28 chain1 셋).
 */
export const TAG_HEAD = "[확인 카드";
export const ASK_TAG_HEAD = "[보인 보기]";

/** 창 밖으로 빠진 말이 있다고 화면(historyWindow.ts)이 맨 앞에 사용자 줄로 적는 안내의 앞머리 */
export const DROPPED_HEAD = "[이 대화의 앞쪽 말";
/** 답 없이 넘어간 말(쓰기 전에 멈춘 턴, 보드 채팅에서 사람끼리 이은 말)의 답 자리 */
export const UNANSWERED_NOTE = "[앞 말에는 답하지 않고 넘어감. 다음 말이 앞 말을 잇거나 고치는 말이 아니면 앞 말은 하지 않음]";

/**
 * 모델에 싣는 기록에서 답 없이 넘어간 사용자 말의 답 자리를 채운다. 바로 이어 이번 말이 온다.
 * 사용자 말이 둘 이어지면 모델에는 한 말로 합쳐져, 멈춘 부탁(「가정통신문 초안 써 줘」)까지 이번 말과 함께 했다.
 * 멈춘 말은 빼지 않는다: 「그거 말고 표로」처럼 이어 말한다.
 */
export const closeUnanswered = (history) => {
  const rows = (Array.isArray(history) ? history : []).filter((row) => row?.content);
  return rows.flatMap((row, i) =>
    row.role === "assistant" || rows[i + 1]?.role === "assistant" || String(row.content).startsWith(DROPPED_HEAD)
      ? [row]
      : [row, { role: "assistant", content: UNANSWERED_NOTE }]
  );
};

/** 문서 본문 끝에 붙은 기록 줄을 뗀다. 본문 가운데의 줄은 건드리지 않는다. */
export const withoutTailTags = (content) => {
  const lines = String(content || "").trimEnd().split("\n");
  const isTag = (line) => !line.trim() || [TAG_HEAD, ASK_TAG_HEAD].some((head) => line.trim().startsWith(head));
  while (lines.length && isTag(lines[lines.length - 1])) lines.pop();
  return lines.join("\n");
};
