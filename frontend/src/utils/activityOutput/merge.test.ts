/** 문서에 쓴 `{{결재.교장}}`: 목록에서 꽂은 자리와 같은 표식이 되고, 답이 그 안의 값으로 들어간다. */
import type { TAltFormField } from "types/altForm";
import { fillOutput, TOutputField } from "./fill";
import { markKey } from "./marks";
import { markOfMerge, mergesToMarks, mergeTokensOf } from "./merge";

const line = { steps: [{ label: "부장" }, { label: "교장" }] };
const fields = [
  { _id: "t", label: "제목", type: "text" },
  { _id: "a", label: "결재", type: "approval", approvalLine: line },
  { _id: "s", label: "학생", type: "userSelect", validation: { people: "student" } },
  { _id: "d", label: "물품", type: "docResponse", content: "" },
  { _id: "n", label: "금액", type: "number" },
] as unknown as TOutputField[];
const step = (label: string, userName: string, status = "approved") => ({ label, status, actedAt: status === "approved" ? "2026-12-30T03:00:00.000Z" : undefined, approver: { user: "u", userId: "u", userName } });
const data = (last = "approved") => ({
  t: "과학의 날 {{결재.교장}}",
  a: { version: 2, currentStep: 1, overallStatus: last, steps: [step("부장", "박부장"), step("교장", "최교장", last)] },
  s: { userName: "이도윤", grade: "2", group: "1" },
  d: "| 품목 | 금액 |\n| --- | --- |\n| 비커 | 42,000 |\n| 종이 | 15,000 |",
  n: "223000",
});
const filled = (content: string, last?: string) =>
  fillOutput(content, { fields, data: data(last), submitter: "김교사", submittedAt: "2026-12-29T03:00:00.000Z", schoolName: "한빛학교" }).replace(/<[^>]*>/g, "").replace(/&#(\d+);/g, (_all, code) => String.fromCharCode(Number(code)));

test("쓴 글이 목록에서 꽂은 자리와 같은 열쇠가 된다. 모르는 이름은 그대로 둔다", () => {
  const key = (text: string) => markOfMerge(text, fields) && markKey(markOfMerge(text, fields)!);
  expect([key("제목"), key("낸 사람"), key("School name"), key("_submittedAt"), key("없는 문항")]).toEqual(["field:t", "submitter", "school", "submittedAt", null]);
  expect(mergesToMarks("{{없는 문항}} {{#each}}", fields)).toBe("{{없는 문항}} {{#each}}");
});

test("답 안의 값을 꺼내 넣는다", () => {
  expect(filled("수신 내부결재 {{제목}}")).not.toContain("최교장");
  expect(filled("부장 {{결재.부장}} 교장 {{결재.교장}} ({{결재.교장.날짜|date:MM.DD}}) {{결재.날짜}}")).toBe("부장 박부장 교장 최교장 (12.30) 2026년 12월 30일");
  expect(filled("위 학생 {{학생.학년·반}} {{학생.이름}}")).toBe("위 학생 2학년 1반 이도윤");
  expect(filled("금 {{물품.금액|sum|number:,}}원 (금{{금액\\|한글}}원) {{낸 날|date:YYYY.MM.DD}} {{학교 이름}}")).toBe("금 57,000원 (금이십이만삼천원) 2026.12.29 한빛학교");
});

test("아직 승인하지 않은 사람의 이름은 찍히지 않는다", () => {
  expect(filled("부장 {{결재.부장}} 교장 {{결재.교장}} 끝 {{결재.날짜}}", "pending").trim()).toBe("부장 박부장 교장  끝");
});

test("문서 탭의 목록에는 결재의 단계와 학생의 학년·반도 나온다", () => {
  expect(mergeTokensOf(fields as TAltFormField[])).toEqual(["제목", "결재", "결재.부장", "결재.교장", "결재.날짜", "학생", "학생.학년·반", "물품", "금액"]);
});
