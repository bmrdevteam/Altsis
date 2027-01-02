import { saidReversed, swappedPeriod } from "../reversedPeriod.js";

const at = (userMessage, more = {}) => ({ userMessage, now: new Date("2027-01-02T03:00:00Z"), timeZone: "Asia/Seoul", ...more });
const WRONG = "활동 기간을 시작 2027년 1월 10일 오전 9시, 마감 2027년 1월 5일 오후 6시로 바꿔 줘";
const date = (text) => new Date(`${text}+09:00`);

test("시작과 마감을 말한 두 날이 거꾸로일 때만 알아본다", () => {
  expect(saidReversed(WRONG, at())).toMatchObject({ start: "2027-01-10", end: "2027-01-05" });
  expect(saidReversed("마감 1월 5일, 시작 1월 10일로 바꿔 줘", at())).toMatchObject({ start: "2027-01-10", end: "2027-01-05" });
  for (const said of ["시작 1월 5일, 마감 1월 10일로 바꿔 줘", "마감 1월 10일, 시작 1월 5일로 바꿔 줘", "마감을 1월 10일에서 1월 5일로 당겨 줘", "「시작 1월 10일 마감 1월 5일」 글 고쳐 줘"]) expect(saidReversed(said, at())).toBeNull();
});

test("모델이 두 날을 맞바꿔 적으면 막고, 답을 들은 뒤나 다른 날짜면 둔다", () => {
  const period = { openAt: date("2027-01-05T18:00:00"), closeAt: date("2027-01-10T09:00:00") };
  expect(swappedPeriod({ id: "activity.period" }, period, at(WRONG))).toContain("어느 날짜가 맞는지 물으세요");
  expect(swappedPeriod({ id: "activity.closeAt" }, period.closeAt, at(WRONG))).not.toBe("");
  expect(swappedPeriod({ id: "activity.period" }, period, at(WRONG, { turnFacts: { periodAsked: true } }))).toBe("");
  expect(swappedPeriod({ id: "activity.period" }, { ...period, openAt: date("2027-01-04T09:00:00"), closeAt: date("2027-01-15T18:00:00") }, at(WRONG))).toBe("");
  expect(swappedPeriod({ id: "activity.pinned" }, true, at(WRONG))).toBe("");
});
