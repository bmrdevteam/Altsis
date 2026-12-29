import { receiverNote } from "../editCare.js";
import { nextWeekSameNote } from "../nextWeekSame.js";
import { shiftsPasted, yearShiftNote } from "../yearShift.js";

test("받는 곳을 정해 주면 앞 문서에 남은 다른 이름의 「귀하」 줄도 고치게 한다(ch-05c)", () => {
  const doc = "수신  푸른내보건소장\n끝.\n\n푸른내건강증진센터장 귀하";
  expect(receiverNote("받는 곳은 푸른내보건소장이야.", doc)).toContain("「푸른내건강증진센터장 귀하」");
  expect(receiverNote("받는 곳은 푸른내보건소장이야.", doc.replace("푸른내건강증진센터장", "푸른내보건소장"))).toBe("");
  expect(receiverNote("인원만 고쳐 줘", doc)).toBe("");
  expect(receiverNote("받는 곳 푸른내보건소, 끝에는 푸른내건강증진센터장 귀하")).toContain("기관 하나만");
});

test("그다음 주 같은 요일은 날짜로 풀어 준다. 날짜가 여럿인 문서는 셈하지 않는다(ch-09c)", () => {
  const ask = "비 오면 그다음 주 같은 요일로 미룬다고 넣어 줘";
  expect(nextWeekSameNote(ask, "일시: 2027년 10월 22일(금) 08:30")).toContain("2027년 10월 29일(금)");
  expect(nextWeekSameNote(ask, "일시: 2027. 12. 31.(금)")).toContain("2028년 1월 7일(금)");
  expect(nextWeekSameNote(ask, "2027년 10월 22일, 2027년 10월 25일")).toBe("");
  expect(nextWeekSameNote("다음 주 금요일로 옮겨 줘", "2027년 10월 22일")).toBe("");
});

test("붙여 준 지난해 글을 올해 것으로 바꿀 때 없던 절을 만들지 않는다(ch-13a)", () => {
  const ask = "지난해 계획서를 올해 것으로 바꿔 줘.\n[캠프]\n기간: 닷새\n대상: 45명";
  expect(shiftsPasted(ask)).toBe(true);
  expect(yearShiftNote(ask)).toContain("원본에 있는 항목만");
  expect(shiftsPasted("작년 계획서를 올해 것으로 바꿔 줘")).toBe(false);
  expect(yearShiftNote("작년 계획서를 올해 것으로 바꿔 줘")).not.toContain("원본에 있는 항목만");
  expect(yearShiftNote("계획서 써 줘")).toBe("");
});
