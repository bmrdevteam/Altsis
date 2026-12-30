import { docKindOf } from "../../core/docSkeletons.js";
import { findVisibleTemplate, listTemplates } from "../../../services/templates.js";
import { asksToWrite } from "../../routing/rules/intent.js";
import { loadDocTemplate } from "../lib/docTemplate.js";
import { designOf } from "../lib/openDesign.js";
import { DESIGNED } from "../../../../tests/fixtures/designedDocument.js";

jest.mock("../../../services/templates.js", () => ({ listTemplates: jest.fn(), findVisibleTemplate: jest.fn(), canUseTemplateKind: () => true }));
jest.mock("../lib/templateDoc.js", () => ({ docOf: (template) => template.payload }));

const ctx = () => ({ user: { _id: "u1", academyId: "a1", locale: "ko" }, turnFacts: {} });
const row = (title, more = {}) => ({ _id: "t1", title, kind: "boardPost", scope: "school", locale: "ko", ...more });

beforeEach(() => {
  listTemplates.mockResolvedValue([]);
  findVisibleTemplate.mockResolvedValue(null);
});

describe("문서를 쓰기 전에 틀을 찾는다", () => {
  it("요청과 템플릿 이름에서 같은 종류를 읽는다", () => {
    expect(docKindOf("국어 수행평가 '서평 쓰기' 계획 세워 줘")).toBe("assessment-plan");
    expect(docKindOf("형성평가 5문항 만들어 줘")).toBe("exam");
    expect(docKindOf("지문과 독해 4문항(객관식 3·서술형 1) 만들어 줘")).toBe("exam");
    expect(docKindOf("일차방정식 활동지 만들어 줘")).toBe("worksheet");
    expect(docKindOf("주간 회의록")).toBe("minutes");
    expect(docKindOf("오늘 급식 뭐야")).toBe("");
  });

  it("학교 템플릿이 없으면 재서 나아진 종류에만 기본 틀을 준다", async () => {
    const note = await loadDocTemplate(ctx(), "국어 수행평가 계획 세워 줘");
    expect(note).toContain("## 6. 미제출과 규칙을 어긴 글의 처리");
    expect(note.length).toBeLessThan(1600);
    for (const said of ["회의록으로 정리해 줘", "활동지 만들어 줘"]) expect(await loadDocTemplate(ctx(), said)).toBe("");
    const { facts, factsMax } = await loadDocTemplate(ctx(), "다음 차시 수업안 짜 줘");
    expect(facts).toContain("<견본>");
    expect(facts).toContain("모둠 수에 한 모둠의 시간을 곱한");
    expect(facts.length).toBeLessThan(factsMax);
  });

  it("시험 문항은 정답 번호를 섞으라고 하고, 앞 시험지를 고치는 턴에도 말한다", async () => {
    expect(await loadDocTemplate(ctx(), "객관식 4문항 시험지 만들어 줘")).toContain("정답 번호");
    expect(await loadDocTemplate(ctx(), "객관식 4문항 시험지 만들어 줘")).toContain("「정답과 해설 (교사용)」");
    expect(await loadDocTemplate({ ...ctx(), priorDoc: { title: "형성평가 문항" } }, "객관식 문항 B형도 만들어 줘")).toContain("형마다");
  });

  it("「짜 줘」·「세워 줘」도 써 달라는 말로 읽는다", () => {
    for (const said of ["수업안 짜 줘", "계획 세워 줄래?", "시간표 짜주세요"]) expect(asksToWrite(said)).toBe(true);
    for (const said of ["회의 날짜 줘", "이거 진짜 줄 거야?"]) expect(asksToWrite(said)).toBe(false);
  });

  it("학교 템플릿이 있으면 그 틀을 사실이 아니라 데이터로 낸다", async () => {
    listTemplates.mockResolvedValue([row("행사 계획서"), row("교무 회의록", { _id: "t2" })]);
    findVisibleTemplate.mockResolvedValue({ title: "교무 회의록", payload: { content: "## 우리 학교 안건\n\n## <b>결정</b>" } });
    const one = ctx();
    const { facts, data } = await loadDocTemplate(one, "회의록으로 정리해 줘");
    expect(findVisibleTemplate).toHaveBeenCalledWith(one.user, "t2");
    expect(facts).toContain("우리 학교 템플릿");
    expect(facts).not.toContain("우리 학교 안건");
    expect(data).toContain("우리 학교 안건");
  });

  it("꾸민 학교 템플릿은 번호 붙은 글로 내고 디자인을 이번 턴에 적어 둔다", async () => {
    listTemplates.mockResolvedValue([row("교무 회의록")]);
    findVisibleTemplate.mockResolvedValue({ title: "교무 회의록", payload: { content: DESIGNED } });
    const one = ctx();
    const { facts, data } = await loadDocTemplate(one, "회의록으로 정리해 줘");
    expect(facts).toContain("[[번호]]");
    expect(data).toContain("[[3]]\n## 목표");
    expect(data).not.toContain("#7a1f5c");
    expect(one.turnFacts.templateDesign.blocks).toHaveLength(7);
  });

  it("꾸민 문서를 열어 두고 쓰는 턴은 그 문서가 틀이다", async () => {
    listTemplates.mockResolvedValue([row("교무 회의록")]);
    expect(await loadDocTemplate({ ...ctx(), docDesign: designOf(DESIGNED) }, "회의록으로 정리해 줘")).toBe("");
  });

  it("다른 학원이 나눈 「전체」 템플릿은 고르지 않는다", async () => {
    listTemplates.mockResolvedValue([row("수행평가 계획", { scope: "global" })]);
    expect(await loadDocTemplate(ctx(), "수행평가 계획 써 줘")).toContain("## 1. 평가 개요");
    expect(await loadDocTemplate(ctx(), "국어 평가 계획 세워 줘. 지필 40%, 수행 60%")).toContain("## 1. 반영 비율");
    expect(await loadDocTemplate(ctx(), "이 안내를 쉬운 한국어로 바꿔 써 줘")).toContain("쉬운 말로 풉니다");
    expect(await loadDocTemplate(ctx(), "출석률이 모자란 학생 보호자께 보낼 안내문 써 줘")).toContain("상담하자고 권하는");
    expect(findVisibleTemplate).not.toHaveBeenCalledWith(expect.anything(), "t1");
  });

  it("앞의 같은 문서를 고치거나, 짧은 글·보드 글·템플릿을 말한 턴에는 싣지 않는다", async () => {
    expect(await loadDocTemplate({ ...ctx(), priorDoc: { title: "회의록" } }, "회의록 다듬어 줘")).toBe("");
    expect(await loadDocTemplate({ ...ctx(), priorDoc: { title: "수업안" } }, "수행평가 계획도 써 줘")).toContain("## 5. 학생 안내문");
    for (const said of ["회의록 세 줄로 짧게 써 줘", "회의록 템플릿으로 써 줘", "회의록 볼 수 있어?"]) expect(await loadDocTemplate(ctx(), said)).toBe("");
  });
});
