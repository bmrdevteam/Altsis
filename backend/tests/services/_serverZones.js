/** 서버 프로세스 시간대를 바꿔 가며 같은 시험을 돌린다(시험 도우미). */
export const SERVER_ZONES = ["UTC", "Asia/Seoul", "America/New_York"];

export const useServerZone = (serverZone) => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = serverZone;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });
};

export const isoOf = (value) => (value instanceof Date ? (Number.isNaN(value.getTime()) ? "Invalid" : value.toISOString()) : value);
