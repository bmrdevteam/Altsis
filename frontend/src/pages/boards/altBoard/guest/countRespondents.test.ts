import { countRespondents } from "./countRespondents";

test("계정으로 여러 번 낸 사람은 한 명, 계정 없이 낸 응답은 저마다 한 명, 빈 줄은 세지 않는다", () => {
  expect(countRespondents([{ _respondent: "a" }, { _respondent: "a" }, { _guest: { no: 1 } }, { _guest: { no: 2 } }, {}])).toBe(3);
});
