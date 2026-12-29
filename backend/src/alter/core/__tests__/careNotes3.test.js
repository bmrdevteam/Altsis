import { longerNote, pointsNote } from "../answerCare.js";
import { contractFor } from "../docContracts.js";
import { receiverNote } from "../editCare.js";
import { nextWeekSameNote } from "../nextWeekSame.js";
import { shiftsPasted, yearShiftNote } from "../yearShift.js";

test("받는 곳을 정해 주면 앞 문서에 남은 다른 이름의 「귀하」 줄도 고치게 한다(ch-05c)", () => {
  const doc = "수신  푸른내보건소장\n끝.\n\n푸른내건강증진센터장 귀하";
  expect(receiverNote("받는 곳은 푸른내보건소장이야.", doc)).toContain("「푸른내건강증진센터장 귀하」");
  expect(receiverNote("받는 곳은 푸른내보건소장이야.", doc.replace("푸른내건강증진센터장", "푸른내보건소장"))).toContain("다시 묻지 마세요");
  expect(receiverNote("받는 곳은 푸른내보건소장이야.")).toBe("");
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

test("부탁한 문서로 종류를 고른다. 참가한 학부모나 평가 요소인 보고서로 고르지 않는다(ch-07a·22b)", () => {
  const kind = (request) => contractFor({ request })?.id;
  expect(kind("목공 교실 결과·정산 보고서 써 줘. 중학생 41명과 학부모 17명 참가")).toBe("report");
  expect(kind("수행평가 '종이 다리 만들기' 채점 기준표 만들어 줘. 설계 15, 보고서 15")).toBeUndefined();
  expect(kind("이 보고서로 학부모 안내문 써 줘")).toBe("parent-letter");
  expect(kind("학부모님께 보낼 가정통신문 써 줘. 보고서도 붙일 거야")).toBe("parent-letter");
});

test("몇 자로 늘려 달라면 앞 글보다 짧게 내지 않게 한다(ch-25c)", () => {
  expect(longerNote("도래 글이 너무 짧네. 300자로 늘려 줘.")).toContain("앞 글보다 반드시 길게");
  expect(longerNote("문항을 둘 늘려 줘")).toBe("");
  expect(longerNote("300자로 줄여 줘")).toBe("");
});

test("배점과 만점을 함께 바꾸라는 말에만 나머지 배점을 두라고 알린다(ch-46a)", () => {
  expect(pointsNote("까닭 배점을 6점으로 올려 줘. 만점도 거기 맞춰서.")).toContain("나머지 배점은 앞 그대로");
  expect(pointsNote("10점 만점으로 채점해 줘")).toBe("");
});
