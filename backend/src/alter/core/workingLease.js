/**
 * 대화의 "작업 중"(status working)이 살아 있는지.
 *
 * 2026-12-12 햇살중 실측: 시험 백엔드를 다시 띄우는 동안 돌던 턴은 프로세스와 함께 사라졌는데 대화는 "working"으로
 * 남았다. 목록은 계속 "진행 중"이고, 끊긴 화면은 3분을 기다린 뒤에야 실패를 보였으며, 그 대화는 지울 수도 없었다.
 * 운영 배포 때도 같다. 시험 서버와 운영이 DB를 함께 쓸 수 있어(추론) 서버가 뜰 때 "working"을 한꺼번에 풀면 다른
 * 서버의 턴을 깬다. 그래서 턴을 도는 프로세스가 짧은 간격으로 workingAt을 새로 찍고(lease), 오래 찍히지 않은
 * "working"은 끊긴 턴으로 본다.
 */

/** 턴이 workingAt을 새로 찍는 간격 */
export const WORKING_TOUCH_MS = 30_000;
/**
 * 이보다 오래 찍히지 않은 working은 끊긴 턴. 찍기 두 번을 놓칠 여유만 둔다.
 * 2분이던 때(#902) 배포 재시작으로 끊긴 화면은 2분 넘게 기다린 뒤에야 실패를 보이고 다시 보냈다.
 */
export const WORKING_LEASE_MS = 75_000;

const stampOf = (row) => {
  const value = row?.workingAt || row?.updatedAt;
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(time) ? time : null;
};

/** 화면·삭제가 보는 상태. 끊긴 working은 "error". 시각을 모르면(옛 기록) 그대로 둔다. */
export const liveStatus = (row, now = Date.now()) => {
  const status = row?.status || "idle";
  if (status !== "working") return status;
  const stamp = stampOf(row);
  return stamp !== null && now - stamp > WORKING_LEASE_MS ? "error" : "working";
};

/** 끊긴 working까지 지울 수 있게 하는 조건(updateMany 필터용) */
export const notLiveWorkingFilter = (now = Date.now()) => {
  const cutoff = new Date(now - WORKING_LEASE_MS);
  return {
    $or: [
      { status: { $ne: "working" } },
      { workingAt: { $lt: cutoff } },
      { workingAt: { $exists: false }, updatedAt: { $lt: cutoff } },
    ],
  };
};
