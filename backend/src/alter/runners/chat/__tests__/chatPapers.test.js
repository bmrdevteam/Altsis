import { paperAsked, writePaper } from "../chatPapers.js";

const DOC = "[작성한 문서「도서관 안내」. 버튼: 복사.]\n# 도서관 안내\n한 사람 3권까지 빌립니다.";
const history = [{ role: "user", content: "도서관 안내문 써 줘" }, { role: "assistant", content: `썼습니다.\n\n${DOC}` }];
const calendar = { pageType: "calendar" };
const asked = (message, extra = {}) => paperAsked({ message, pageContext: calendar, ...extra });
const usage = { promptTokens: 1, candidatesTokens: 1, totalTokens: 2 };

describe("챗봇이 문서 스킬에 맡기는 말(#2847 130묶음)", () => {
  test.each([
    "중2 이차방정식 쪽지시험 5문항. 20점 만점이고 15분.",
    "토론 수업 채점 기준표 좀. 30점 만점에 상중하 세 단계. '잘함' 같은 말 말고 본 대로 고를 수 있게.",
    "동아리 담당자 인수인계서 초안 써 줘.",
    "과학 실험 수업 지도안 써 줘. 준비물 수량도 넣어 줘.",
    "현장체험학습 준비 회의록 초안 써 줘. 안건 3개와 준비물 표를 넣어 줘.",
    "졸업식 개회식에서 3분 동안 읽을 대본 써 줘.",
  ])("맡긴다: %s", (message) => expect(asked(message)).toBe(true));

  test.each([
    "형성평가와 총괄평가 차이가 뭐야?",
    "수행평가 루브릭 짤 때 주의할 점",
    "가정통신문 첫 인사말 한 문단 써줘",
    "연극부 대본은 어떻게 쓰는 게 좋아?",
    "학생 상담할 때 좋은 질문 추천해줘",
    "가정통신문 만들어서 보드에 올려 줘",
    "실험 재료 구입 품의서 써 줘",
    "현장체험학습 신청서 써 줘",
    "현장체험학습 회의록 써서 결재 올려 줘",
  ])("챗봇이나 넘김이 받는다: %s", (message) => expect(asked(message)).toBe(false));

  test("이 대화의 문서를 고치는 말은 맡고, 문서가 없으면 맡지 않는다", () => {
    expect(asked("5권으로 바꿔 줘", { history })).toBe(true);
    expect(asked("5권으로 바꿔 줘")).toBe(false);
  });

  test("고칠 것이 없다는 답도 문서 스킬의 답이다(#3223 135묶음)", async () => {
    const prepared = { input: { message: "연체료 줄을 빼 줘", history }, ctx: { pageContext: calendar, user: { _id: "u" } } };
    const complete = async () => ({ text: "<<<NONE>>>\n문서에 연체료 줄은 없습니다.", usage });
    expect(await writePaper({ prepared, skillGate: {}, complete })).toMatchObject({ made: { text: "문서에 연체료 줄은 없습니다." }, toAgent: false });
  });

  test("새 문서를 시킨 말이 아니라고 하면 쓰지 않고 쓴 양만 남긴다", async () => {
    const prepared = { input: { message: "중2 이차방정식 쪽지시험 5문항. 20점 만점이고 15분.", history: [] }, ctx: { pageContext: calendar } };
    const templates = jest.spyOn(await import("../../../tools/lib/docTemplate.js"), "hasSchoolTemplate").mockResolvedValue(false);
    const complete = async () => ({ text: '{"documents":["쪽지시험"],"other":true,"needs_lookup":false}', usage });
    expect(await writePaper({ prepared, skillGate: {}, complete })).toEqual({ made: null, usage, toAgent: false, miss: "doc:judge-other" });
    const lookup = async () => ({ text: '{"documents":["쪽지시험"],"needs_lookup":true}', usage });
    expect(await writePaper({ prepared, skillGate: {}, complete: lookup })).toEqual({ made: null, usage, toAgent: true, miss: "doc:judge-lookup" });
    templates.mockRestore();
  });
});
