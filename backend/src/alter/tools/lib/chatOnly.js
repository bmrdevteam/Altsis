/**
 * 사람이 보는 채팅 턴에만 내놓는 도구의 include 판단.
 * 러너가 mode를 넘기면 그것으로 본다. 예약 도구 유무로 보면, 학원이 예약 실행을 꺼 둔 채팅에서도
 * 채팅 전용 도구가 함께 빠진다. mode가 없으면(예전 호출, 테스트) 예약 도구가 빠진 실행을 무인 실행으로 본다.
 */
export const chatOnly = (deps = {}) => {
  if (deps.includeTriggerTool) return false;
  if (deps.mode) return deps.mode === "chat";
  return deps.includeScheduleTool !== false;
};
