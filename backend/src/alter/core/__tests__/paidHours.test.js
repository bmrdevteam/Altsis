import { paidHoursNote, wrongPaidHours } from "../paidHours.js";

const doc = (n) => `- 일시: 2027년 4월 7일(수) 10:00~12:00\n- 시간당 80,000원 × ${n}시간 = ${80 * n},000원\n| 10:00~10:10 | 소개 |`;

test("사용자가 정한 시각과 시간당 값에 곱한 시간이 다르면 알린다", () => {
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: doc(3) })).toHaveLength(1);
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: doc(2) })).toEqual([]);
  expect(wrongPaidHours({ request: "강사 이름도 넣어 줘", after: doc(3) })).toEqual([]);
});

test("단가·시간·합계를 표의 줄마다 나눠 적은 것도 본다(full9 ch-03c)", () => {
  const table = (n) => `- 일시: 4월 7일(수) 10:00~12:00\n| 단가 | 시간당 80,000원 |\n| 시간 | ${n}시간 |\n| 합계 | ${80 * n},000원 |`;
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: table(3) })).toHaveLength(1);
  expect(wrongPaidHours({ request: "시간도 10시~12시가 맞아. 고쳐 줘.", after: table(2) })).toEqual([]);
});

test("처음 받은 메모의 시각과 곱한 시간이 다르면 알리게 한다", () => {
  expect(paidHoursNote("특강 4월 7일 10:00~12:00\n강사료 시간당 80,000원 × 3시간 = 240,000원")).toContain("2시간인데");
  expect(paidHoursNote("특강 4월 7일 10:00~12:00\n강사료 시간당 80,000원 × 2시간 = 160,000원")).toBe("");
  expect(paidHoursNote("특강 10:00~12:00, 강사료 240,000원")).toBe("");
});
