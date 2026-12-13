/**
 * 실행 방식(채팅·예약·이벤트)마다 모델에게 줄 도구를 고르는 규칙 한 곳.
 * 예약·이벤트는 사람이 보지 않는 실행이라 쓰기 도구와 채팅 전용 도구를 싣지 않는다.
 * 루프(runAlterAgent)와 프롬프트 의미 테스트가 같은 함수를 쓴다.
 */
export const UNATTENDED = new Set(["schedule", "event"]);

export const isWriteTool = (tool) => tool?.readOnly === false || tool?.effect === "write";

export const runsInMode = (tool, mode) => {
  if (tool?.chatOnly === true && mode !== "chat") return false;
  if (UNATTENDED.has(mode) && isWriteTool(tool)) return false;
  return true;
};
