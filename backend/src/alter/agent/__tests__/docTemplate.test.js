import { loadToolPrereadParts } from "../toolPrereads.js";
import { docKindOf } from "../../core/docSkeletons.js";
import { findVisibleTemplate, listTemplates } from "../../../services/templates.js";
import { loadDocTemplate } from "../../tools/lib/docTemplate.js";

jest.mock("../../../services/templates.js", () => ({ listTemplates: jest.fn(), findVisibleTemplate: jest.fn(), canUseTemplateKind: () => true }));
jest.mock("../../tools/lib/templateDoc.js", () => ({ docOf: (template) => template.payload }));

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
    expect(docKindOf("일차방정식 활동지 만들어 줘")).toBe("worksheet");
    expect(docKindOf("주간 회의록")).toBe("minutes");
    expect(docKindOf("오늘 급식 뭐야")).toBe("");
  });

  it("학교 템플릿이 없으면 기본 틀을 준다", async () => {
    const note = await loadDocTemplate(ctx(), "회의록으로 정리해 줘");
    expect(note).toContain("## 정하지 못한 것");
    expect(note.length).toBeLessThan(1600);
  });

  it("학교 템플릿이 있으면 그 틀을 데이터 칸으로 싣고, 남이 쓴 글을 읽었다고 표시한다", async () => {
    listTemplates.mockResolvedValue([row("행사 계획서"), row("교무 회의록", { _id: "t2" })]);
    findVisibleTemplate.mockResolvedValue({ title: "교무 회의록", payload: { content: "## 우리 학교 안건\n\n## <b>결정</b>" } });
    const one = ctx();
    const { facts, data } = await loadToolPrereadParts({ ctx: one, message: "회의록으로 정리해 줘", tools: [{ name: "write_document", preread: loadDocTemplate }] });
    expect(findVisibleTemplate).toHaveBeenCalledWith(one.user, "t2");
    expect(facts).toContain("우리 학교 템플릿");
    expect(facts).not.toContain("우리 학교 안건");
    expect(data).toContain("우리 학교 안건");
    expect(one.turnFacts.untrustedSources).toEqual(["write_document"]);
  });

  it("다른 학원이 나눈 「전체」 템플릿은 고르지 않는다", async () => {
    listTemplates.mockResolvedValue([row("회의록", { scope: "global" })]);
    expect(await loadDocTemplate(ctx(), "회의록 써 줘")).toContain("## 결정한 것");
    expect(findVisibleTemplate).not.toHaveBeenCalledWith(expect.anything(), "t1");
  });

  it("앞의 같은 문서를 고치거나, 짧은 글·보드 글·템플릿을 말한 턴에는 싣지 않는다", async () => {
    expect(await loadDocTemplate({ ...ctx(), priorDoc: { title: "회의록" } }, "회의록 다듬어 줘")).toBe("");
    expect(await loadDocTemplate({ ...ctx(), priorDoc: { title: "수업안" } }, "회의록도 써 줘")).toContain("## 할 일");
    for (const said of ["회의록 세 줄로 짧게 써 줘", "회의록 템플릿으로 써 줘", "회의록 볼 수 있어?"]) expect(await loadDocTemplate(ctx(), said)).toBe("");
  });
});
