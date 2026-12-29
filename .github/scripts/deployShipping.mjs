/**
 * 시험 서버에 실제로 올라가는 중인 배포가 있는가. 모으느라 기다리는 회차(deployGate.mjs)도 GitHub에는 in_progress로 보이는데,
 * 그것까지 기다리면 배포는 측정을, 측정은 배포를 기다려 회차마다 20분을 버린다(2026-12-27: 13문제 측정이 4분에서 25분으로).
 */
export const GATHER_JOB = "모으기";

/**
 * @param {{ id: number, status: string }[]} runs
 * @param {(run: object) => Promise<{ name: string, conclusion: string | null }[]>} jobsOf
 */
export const isShipping = async (runs, jobsOf) => {
  for (const run of runs.filter((one) => one.status !== "completed")) {
    const gather = (await jobsOf(run)).find((job) => job.name === GATHER_JOB);
    if (gather?.conclusion === "success") return true;
  }
  return false;
};
