/**
 * 소켓을 끊는 함수를 웹소켓이 등록한다: 로그아웃한 세션 하나(closeSessionSockets),
 * 더 접속할 수 없게 된 세션 모두(sweepSessionSockets).
 * 컨트롤러는 소켓 서버를 직접 불러오지 않는다(테스트와 의존 방향을 가볍게).
 */
let closer = null;
let sweeper = null;

export const setSessionSocketCloser = (fn) => {
  closer = typeof fn === "function" ? fn : null;
};

export const closeSessionSockets = (sessionId) => {
  if (closer && sessionId) closer(sessionId);
};

export const setSessionSocketSweeper = (fn) => {
  sweeper = typeof fn === "function" ? fn : null;
};

/** 계정이나 학원을 끈 뒤 부른다. 다음 정기 확인을 기다리지 않고 열린 소켓을 바로 다시 본다. */
export const sweepSessionSockets = () => {
  if (sweeper) sweeper();
};
