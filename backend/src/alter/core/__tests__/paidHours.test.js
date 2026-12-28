import { wrongPaidHours } from "../paidHours.js";

const doc = (n) => `- 일시: 2027년 4월 7일(수) 10:00~12:00\n- 시간당 80,000원 × ${n}시간 = ${80 * n},000원\n| 10:00~10:10 | 소개 |`;

test("사용자가 정한 시각과 시간당 값에 곱한 시간이 다르면 알린다", () => {
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: doc(3) })).toHaveLength(1);
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: doc(2) })).toEqual([]);
  expect(wrongPaidHours({ request: "강사 이름도 넣어 줘", after: doc(3) })).toEqual([]);
});
