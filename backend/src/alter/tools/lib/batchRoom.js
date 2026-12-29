/**
 * 확인 카드 하나에 함께 담는 쓰기 수. 서로 다른 일은 셋까지다(더 많으면 카드를 다 읽고 누르기 어렵다).
 * 같은 꼴로 줄지어 읽히는 알림·일정 만들기는 여덟까지 담는다: 행사 넷의 준비 알림을 셋만 담고 답과 문서에는
 * 넷 다 잡았다고 적었다(2026-12-28 chain2 ch-12d).
 */
export const WRITE_BATCH_LIMIT = 3;
const LINED_LIMIT = 8;
const LINED = new Set(["create_reminder", "create_calendar_event"]);

/** @returns {object|null} 자리가 없으면 모델에게 돌려줄 결과 */
export const batchFull = (earlier, toolName) => {
  const lined = LINED.has(toolName) && earlier.every((one) => one.toolName === toolName);
  const limit = lined ? LINED_LIMIT : WRITE_BATCH_LIMIT;
  if (earlier.length < limit) return null;
  return {
    summary: `확인 카드 하나에는 ${limit}가지까지 담습니다. 이 일은 카드에 담기지 않았습니다. 답과 문서에 이 일까지 했다고 적지 말고, 지금 카드를 처리한 뒤 나머지를 다시 요청해 달라고 안내하세요.`,
    error: "ONE_CARD_PER_TURN",
    readOnly: true,
  };
};
