/** 그림에서 잘라 낸 몫. 왼쪽·위·오른쪽·아래, 0부터 1 */
export type TCropRect = { l: number; t: number; r: number; b: number };
export const WHOLE: TCropRect = { l: 0, t: 0, r: 0, b: 0 };
/** 끄는 자리: 변의 이름(tl은 왼쪽 위), 빈 글이면 자른 틀 전체 */
export type TGrip = "" | "l" | "r" | "t" | "b" | "tl" | "tr" | "bl" | "br";

/** 남는 부분의 가장 작은 너비와 높이 */
const LEAST = 0.05;
const within = (value: number, max: number) => Math.max(0, Math.min(max, value));

/** 끈 만큼(그림에 견준 몫) 옮긴 자르기 */
export const dragCrop = (from: TCropRect, grip: TGrip, dx: number, dy: number): TCropRect => {
  if (!grip) {
    const x = Math.max(-from.l, Math.min(from.r, dx));
    const y = Math.max(-from.t, Math.min(from.b, dy));
    return { l: from.l + x, r: from.r - x, t: from.t + y, b: from.b - y };
  }
  return {
    l: grip.includes("l") ? within(from.l + dx, 1 - from.r - LEAST) : from.l,
    r: grip.includes("r") ? within(from.r - dx, 1 - from.l - LEAST) : from.r,
    t: grip.includes("t") ? within(from.t + dy, 1 - from.b - LEAST) : from.t,
    b: grip.includes("b") ? within(from.b - dy, 1 - from.t - LEAST) : from.b,
  };
};
