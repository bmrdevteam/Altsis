import { dropFalseMarks, unwrittenEdit, unwrittenEditClaims } from "../unwrittenEdit.js";
import { absentQuotes } from "../editTruth.js";
import { recountedTitle } from "../titleCount.js";
import { charCountNote, rubricNote } from "../answerCare.js";

const prior = { title: "토론 수업안", content: "## 1. 목표\n- 논증을 안다\n\n## 2. 시간표\n| 단계 | 분 |\n|---|---|\n| 도입 | 5 |" };
const message = "예상 답안을 문서 끝에 표로 붙여 줘.";
const tools = new Map([["write_document", { readOnly: true }], ["change_setting", { readOnly: false }], ["run_code", { readOnly: true }]]);

describe("문서를 다시 쓰지 않고 고쳤다고 한 답(#2979)", () => {
  it("끝낸 일로 말한 문장을 짚고 문서 도구를 부르게 한다", () => {
    const text = "예상 답안을 문서 끝에 표로 추가해 다시 작성했습니다. 보이지 않으면 알려 주세요.";
    expect(unwrittenEditClaims({ text, message, prior })).toEqual(["예상 답안을 문서 끝에 표로 추가해 다시 작성했습니다."]);
    expect(unwrittenEdit({ text, message, prior, called: new Set(["run_code"]), byName: tools })[0]).toMatchObject({ tool: "write_document" });
    expect(unwrittenEdit({ text, message, prior, called: new Set(["change_setting"]), byName: tools })).toEqual([]);
  });
  it("고칠 곳을 문서의 낱말로만 가리켜도 짚는다(chain ch-22b)", () => {
    const plan = { title: "종이 다리 평가 계획", content: "| 제작 | 기준 |\n|---|---|\n| 제작 20점 | 튼튼함 |\n| 설계 15점 | 도면 |" };
    const ask = "제작 기준만 더 구체적으로 써 줘. 설계랑 보고서 줄은 그대로.";
    expect(unwrittenEditClaims({ text: "제작 기준표의 제작 행을 구체화했습니다.", message: ask, prior: plan })).toHaveLength(1);
  });
  it("고칠 곳이 말에 안 드러나도 답이 문서를 고쳤다고 하면 짚는다(chain ch-15a)", () => {
    const ask = "4월 5일은 재량휴업일이래. 그날은 빼고 뒤로 밀어 줘.";
    const claims = unwrittenEditClaims({ text: "3차시부터 밀었습니다. 문서의 차시 표에 날짜를 반영했고, 안내 문장도 적어 두었습니다.", message: ask, prior });
    expect(claims).toEqual(["문서의 차시 표에 날짜를 반영했고, 안내 문장도 적어 두었습니다."]);
  });
  it("문장 앞쪽의 부정은 까닭일 뿐이라 고쳤다는 말로 본다(chain ch-07c)", () => {
    const ask = "참가자 소감도 한 문단 넣어 줘. 조사는 안 했어.";
    const said = "소감 조사를 하지 않았으므로 그 사정을 밝히는 문단을 2절 뒤에 넣었습니다.";
    expect(unwrittenEditClaims({ text: said, message: ask, prior })).toEqual([said]);
    for (const denied of ["자료가 없어 그 문단은 넣지 않았습니다.", "소감이 없어 넣지 못했습니다.", "바꿀 곳이 없었습니다."]) expect(unwrittenEditClaims({ text: denied, message: ask, prior })).toEqual([]);
  });
  it("되묻거나, 못 했다고 하거나, 앞 문서가 없거나, 고치라는 말이 아니면 두어 둔다", () => {
    expect(unwrittenEditClaims({ text: "표를 어디에 넣을까요? 두 곳을 찾았습니다.", message, prior })).toEqual([]);
    expect(unwrittenEditClaims({ text: "문서를 아직 고치지 못했습니다. 그런 부분이 없습니다. 표는 이미 있습니다.", message, prior })).toEqual([]);
    expect(unwrittenEditClaims({ text: "추가했습니다.", message, prior: null })).toEqual([]);
    expect(unwrittenEditClaims({ text: "일정을 읽었습니다.", message: "내일 일정 알려 줘", prior })).toEqual([]);
  });
});

describe("셈과 채점 기준 안내", () => {
  it("그 말이 있을 때만 붙는다", () => {
    expect(charCountNote("세 줄로 쓰고 글자 수도 확인해 줘")).toContain("목록 번호");
    expect(rubricNote("서술형 채점 기준을 고쳐 줘")).toContain("점수가 하나만");
    expect(charCountNote("내일 일정") + rubricNote("내일 일정")).toBe("");
  });
});

test("차시를 줄이면 문서 이름의 수도 따라간다(chain ch-15a)", () => {
  const title = "고2 지리 수업안 (8차시)";
  const request = "월·금으로 다시 잡고 7차시로 줄여 줘. 5일은 쉬어.";
  expect(recountedTitle(title, { request, content: "- 차시: 7차시 (50분씩)" })).toBe("고2 지리 수업안 (7차시)");
  expect(recountedTitle(title, { request, content: "- 차시: 8차시" })).toBe(title);
  expect(recountedTitle(title, { request: "표로 바꿔 줘", content: "- 차시: 8차시" })).toBe(title);
});

it("총수를 말하지 않고 고친 문서도 앞 본문의 같은 줄을 보고 이름의 수를 맞춘다(ch-21a)", () => {
  const title = "이원목적분류표 (21문항 · 100점)";
  const request = "지식 3문항을 빼고 적용 2문항을 늘려 줘.";
  const before = "- 문항 수: 21문항 / 총점: 100점\n- 지식 10문항";
  expect(recountedTitle(title, { request, prior: before, content: "- 문항 수: 20문항 / 총점: 100점\n- 지식 7문항, 적용 7문항" })).toBe("이원목적분류표 (20문항 · 100점)");
  // 본문에 「8차시에서 7차시로」라고 적어 옛 수가 남아 있어도 말머리 줄의 수를 따른다(ch-15a).
  expect(recountedTitle("수업안 (8차시)", { request: "7차시로 줄여 줘", prior: "- 차시: 8차시 (50분)", content: "- 차시: 7차시 (50분)\n- 8차시에서 7차시로 줄였습니다." })).toBe("수업안 (7차시)");
  expect(recountedTitle(title, { request, prior: before, content: "- 지식 7문항\n- 적용 7문항" })).toBe(title);
});

it("문서를 제 이름으로 불러도 고쳤다는 말을 찾고, 그대로 두었다는 말은 세지 않는다(ch-01c·ch-04b)", () => {
  const prior = { title: "급식 재료 구입 품의서", content: "| 장갑 | 확인 필요 |" };
  const message = "장갑은 한 켤레 6,500원이래.";
  expect(unwrittenEditClaims({ text: "품의서의 장갑 금액과 합계를 고쳐 두었습니다.", message, prior })).toHaveLength(1);
  expect(unwrittenEditClaims({ text: "이미 표라서 문서는 그대로 두었습니다.", message, prior })).toEqual([]);
  expect(unwrittenEditClaims({ text: "이번 연수는 차량으로 다녀왔습니다.", message, prior: { ...prior, title: "흙 관리 연수" } })).toEqual([]);
});

it("문서에 없는 빈칸 표시를 두었다고 적은 줄은 뺀다(ch-12d)", () => {
  const line = "- 장소는 아직 정해지지 않아 '(추후 확정)'으로 두었습니다.";
  expect(dropFalseMarks(`| 행사 | 날짜 |\n${line}\n- 끝`)).toBe("| 행사 | 날짜 |\n- 끝");
  for (const text of [`장소: (추후 확정)\n${line}`, "- 단원명 「(교과서 확인)」", "- 필요하면 '(추후 입력)'으로 추가하세요."]) expect(dropFalseMarks(text)).toBe(text);
  expect(absentQuotes({ text: "장소는 '(추후 확정)'으로 두었습니다.", content: line, known: "" })).toEqual(["(추후 확정)"]);
});

test("이름에 적은 차시 범위의 끝 수는 총수가 아니다(#2847 74묶음 「(1~1차시)」)", () => {
  const at = { request: "활동지를 새 문서로 만들어 줘. 1차시 활동 포함", prior: "- 차시: 2차시", content: "## 1차시 활동" };
  expect(recountedTitle("활동지 (1~2차시)", at)).toBe("활동지 (1~2차시)");
});
