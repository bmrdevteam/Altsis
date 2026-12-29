/**
 * 시험에서 「브라우저 시간대」(시험 프로세스의 TZ)를 바꾼다.
 * jest는 시험에 process.env의 사본을 주므로 `process.env.TZ = …`로는 시각이 바뀌지 않는다.
 * 그래서 바깥(진짜) process를 찾아 바꾸고, 실제로 바뀌었는지 확인한다.
 */
import vm from "vm";

const realProcess = (): NodeJS.Process => vm.runInThisContext("process");

const WINTER_OFFSET: Record<string, number> = { UTC: 0, "Asia/Seoul": -540, "America/New_York": 300 };

/** 시험에 쓰는 브라우저 시간대 세 가지 */
export const BROWSER_ZONES = ["UTC", "Asia/Seoul", "America/New_York"] as const;

/** describe 안에서 부른다: 그 묶음의 시험이 도는 동안 브라우저 시간대를 zone으로 둔다. */
export const useBrowserZone = (zone: string) => {
  let before: string | undefined;
  beforeAll(() => {
    before = realProcess().env.TZ;
    realProcess().env.TZ = zone;
    const offset = new Date(2026, 0, 1).getTimezoneOffset();
    if (zone in WINTER_OFFSET && offset !== WINTER_OFFSET[zone]) {
      throw new Error(`브라우저 시간대를 ${zone}으로 바꾸지 못했습니다(오프셋 ${offset}분).`);
    }
  });
  afterAll(() => {
    if (before === undefined) delete realProcess().env.TZ;
    else realProcess().env.TZ = before;
  });
};
