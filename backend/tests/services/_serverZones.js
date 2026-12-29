/**
 * 시험 도우미. jest 안에서는 `process.env.TZ`를 바꿔도 프로세스 시간대가 바뀌지 않는다(jest가 process를 복사해 준다).
 * 그래서 시험은 지금 프로세스의 시간대 하나로 돌고(이름표로만 쓴다), 「서버가 어느 시간대에서 돌든 골든과 같다」는
 * `serverZoneGolden.test.js`가 node를 TZ마다 따로 띄워 확인한다. CI는 전체 시험을 `TZ=America/New_York`으로도 한 번 더 돈다.
 */
export const SERVER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const SERVER_ZONES = [SERVER_ZONE];

/** 이 프로세스가 서울 시각으로 도는지(운영 서버와 같은 조건). */
export const IS_SEOUL_SERVER = new Date(2026, 0, 1).getTimezoneOffset() === -540 && new Date(2026, 6, 1).getTimezoneOffset() === -540;

/** 예전 시험 꼴을 지키는 빈 자리(시간대는 프로세스를 띄울 때 정해진다). */
export const useServerZone = () => {};

export const isoOf = (value) => (value instanceof Date ? (Number.isNaN(value.getTime()) ? "Invalid" : value.toISOString()) : value);
