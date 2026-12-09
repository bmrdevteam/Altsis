/**
 * 로그아웃한 세션의 소켓을 끊는 함수를 웹소켓이 등록한다.
 * 컨트롤러는 소켓 서버를 직접 불러오지 않는다(테스트와 의존 방향을 가볍게).
 */
let closer = null;

export const setSessionSocketCloser = (fn) => {
  closer = typeof fn === "function" ? fn : null;
};

export const closeSessionSockets = (sessionId) => {
  if (closer && sessionId) closer(sessionId);
};
