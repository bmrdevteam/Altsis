/**
 * 시험 서버 배포 모으기: 지금 올릴지, 기다릴지, 다른 배포에 함께 올라갔는지 정한다(순수 함수).
 *
 * 2026-12-26 하루에 서버 배포가 75번 나왔고, 이틀 동안 102번 가운데 73번은 앞 배포에서 30분이 지나지 않아 또 나온 것이었다.
 * 배포할 때마다 서버가 다시 켜져 도는 측정이 끊긴다. 그래서 30분에 한 번으로 모으고, 측정이 돌면 끝난 뒤 올린다.
 * 조용하던 때의 첫 배포는 기다리지 않는다.
 */
const MINUTE = 60_000;
export const GAP_MS = 30 * MINUTE;
/** 측정을 기다리는 끝. 측정이 이어지면 배포가 영영 밀린다(가장 긴 회차가 31분). */
export const MEASURE_MS = 40 * MINUTE;
export const URGENT_MARK = "[바로]";

const wait = (why, ms) => ({ act: "wait", why, ms });

/**
 * @param {{ mine: string, head: string, included: boolean, busy: boolean, headFailed: boolean, urgent: boolean, rerun: boolean,
 *   measuring: boolean, pushedAt: number, lastDeployAt: number | null }} state
 *   included: 마지막으로 올라간 커밋에 내 커밋이 들어 있다. busy: 다른 배포가 이미 올라가는 중이다.
 * @returns {{ act: "go" | "done" | "fail" | "wait", why: string, ms?: number }}
 */
export const decide = (state, now = Date.now()) => {
  const isHead = state.mine === state.head;
  if (state.included && !(state.rerun && isHead)) return { act: "done", why: "다른 배포에 함께 올라갔습니다" };
  if (state.busy) return wait("앞 배포가 올라가는 중입니다", MINUTE);
  if (!isHead) {
    if (state.headFailed) return { act: "fail", why: "함께 올리려던 마지막 커밋의 배포가 실패했습니다" };
    return wait("더 새 커밋이 함께 올립니다", 2 * MINUTE);
  }
  if (state.rerun) return { act: "go", why: "다시 돌린 배포라 바로 올립니다" };
  if (state.urgent) return { act: "go", why: `${URGENT_MARK} 표시가 있어 바로 올립니다` };
  const open = state.lastDeployAt === null ? state.pushedAt : state.lastDeployAt + GAP_MS;
  if (now < open) return wait(`앞 배포에서 30분이 지날 때까지 모읍니다(${Math.ceil((open - now) / MINUTE)}분 남음)`, Math.min(open - now, 2 * MINUTE));
  if (state.measuring && now < Math.max(open, state.pushedAt) + MEASURE_MS) return wait("Alter 측정이 끝나기를 기다립니다", MINUTE);
  return { act: "go", why: "지금 올립니다" };
};
