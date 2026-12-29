/**
 * 요청 밖(소켓, 예약 작업, 잊힌 Promise)에서 잡히지 않은 거부가 프로세스를 끄지 않게 기록만 한다.
 *
 * 요청 안의 거부는 asyncRouteErrors가 오류 응답으로 바꾼다. 이 처리기는 그 밖의 마지막 그물이다.
 * Node 15부터 처리기가 없는 거부는 프로세스를 끝내고, 컨테이너가 다시 켜지는 동안 모든 사용자의
 * 요청과 실시간 연결이 끊긴다. 동기 예외(uncaughtException)는 상태를 믿을 수 없으므로 그대로 둔다.
 */

const INSTALLED = Symbol.for("altsis.processGuards");

/**
 * @param {{ error: (msg: string) => void }} logger
 * @param {NodeJS.Process} [proc] 시험용
 */
export function installProcessGuards(logger, proc = process) {
  if (proc[INSTALLED]) return;
  proc.on("unhandledRejection", (reason) => {
    const detail = reason instanceof Error ? reason.stack || reason.message : String(reason);
    logger.error(`unhandledRejection: ${detail}`);
  });
  proc[INSTALLED] = true;
}
