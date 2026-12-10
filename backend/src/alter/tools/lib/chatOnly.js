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

/**
 * 채팅과 시간 예약에 내놓는 도구. 시간 예약은 본인이 쓴 요청으로 돌고 결과도 본인에게만 가므로
 * 학생 명단·평가·기록을 읽어도 된다. 다른 사람이 보낸 글을 읽는 이벤트 예약에는 주지 않는다.
 */
export const notInEvent = (deps = {}) => {
  if (deps.includeTriggerTool) return false;
  if (deps.mode) return deps.mode === "chat" || deps.mode === "schedule";
  // mode가 없으면 예약인지 이벤트인지 모르므로 chatOnly와 같이 무인 실행에서는 뺀다.
  return deps.includeScheduleTool !== false;
};
