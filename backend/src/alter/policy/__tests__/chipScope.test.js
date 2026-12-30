import { logger } from "../../../log/logger.js";
import { registerAuditPort, resetAuditPort } from "../../skills/auditPort.js";
import { lockedChipRefusal } from "../chipScope.js";

describe("locked chip", () => {
  const notes = [];

  beforeEach(() => {
    notes.length = 0;
    registerAuditPort(async (entry) => {
      notes.push(entry);
    });
  });

  afterEach(() => {
    resetAuditPort();
    jest.restoreAllMocks();
  });

  test.each([
    ["form-response-draft", "이 응답 채점해 줘", "assessment-grade"],
    ["document-review", "이 응답 채점해 줘", "assessment-grade"],
    ["form-response-draft", "신청서 사유 응답 써 줘", undefined],
    ["activity-draft", "채점 기준 있는 퀴즈 활동 만들어 줘", undefined],
    ["form-draft", "채점 칸이 있는 양식 만들어 줘", undefined],
    ["assessment-grade", "이 응답 채점해 줘", undefined],
    ["document-draft", "설명 방법 활동지 만들어 줘", undefined],
    ["document-draft", "책장 구입 품의서 써 줘", undefined],
  ])("채점은 채점 칩만 맡고, 다른 칩에서는 에이전트로 넘긴다: %s 「%s」", async (skillId, message, blocked) => {
    const refused = await lockedChipRefusal({ skillId, message });
    expect(refused?.blocked).toBe(blocked);
    if (blocked) expect(refused).toMatchObject({ handoff: true, text: expect.stringContaining("에이전트로 이어서 할까요?") });
  });

  test("a form chip blocks web search and records the denial", async () => {
    const info = jest.spyOn(logger, "info").mockImplementation(() => {});
    const refused = await lockedChipRefusal({
      skillId: "form-draft",
      message: "오늘 서울 날씨 검색해줘",
      academyId: "demo",
      userId: "admin-1",
      role: "admin",
    });
    expect(refused.reasonCode).toBe("CHIP_SCOPE");
    expect(refused.blocked).toBe("web_search");
    expect(refused.text).toContain("양식");
    expect(info).toHaveBeenCalledWith(
      expect.stringContaining("blocked=web_search")
    );
    expect(notes).toEqual([
      expect.objectContaining({
        skillId: "web_search",
        decision: "deny",
        reasonCode: "CHIP_SCOPE",
      }),
    ]);
  });

  test("a form request on the form chip is not refused", async () => {
    const refused = await lockedChipRefusal({
      skillId: "form-draft",
      message: "10학년 주간 시간표 양식 초안을 만들어줘",
      academyId: "demo",
      userId: "admin-1",
      role: "admin",
    });
    expect(refused).toBeNull();
    expect(notes).toEqual([]);
  });

  test("chat and agent chips do not lock the turn", async () => {
    expect(
      await lockedChipRefusal({
        skillId: "chat",
        message: "오늘 서울 날씨 검색해줘",
      })
    ).toBeNull();
  });

  test("수업 칩은 학습내용·평가계획 초안을 칩 일로 읽는다(#807)", async () => {
    jest.spyOn(logger, "info").mockImplementation(() => {});
    expect(
      await lockedChipRefusal({
        skillId: "syllabus-draft",
        message: "2학년 대상 환경 과학 2학점 수업의 주차별 학습내용과 평가계획 초안을 만들어 줘.",
        role: "admin",
      })
    ).toBeNull();
    // 칩 일의 말이 있어도 웹 검색은 막는다.
    const web = await lockedChipRefusal({
      skillId: "syllabus-draft",
      message: "오늘 서울 날씨 검색해서 교재 소개에 넣어 줘",
      role: "admin",
    });
    expect(web?.blocked).toBe("web_search");
    // 칩 일의 말이 없고 다른 스킬 일이면 여전히 막는다.
    const other = await lockedChipRefusal({
      skillId: "syllabus-draft",
      message: "다음 주 학부모 공지 초안 써 줘",
      role: "admin",
    });
    expect(other?.blocked).toBe("document-draft");
  });

  test("a filing ask under the activity chip points to the response screen, not the activity draft (#829)", async () => {
    jest.spyOn(logger, "info").mockImplementation(() => {});
    const refused = await lockedChipRefusal({
      skillId: "activity-draft",
      message: "이 활동에 조퇴 기안 써 줘",
      academyId: "demo",
      userId: "t1",
      role: "teacher",
    });
    expect(refused.reasonCode).toBe("CHIP_SCOPE");
    expect(refused.blocked).toBe("form-response-draft");
    expect(refused.text).toContain("응답 화면");
  });

  test("the activity chip still drafts activities", async () => {
    expect(
      await lockedChipRefusal({ skillId: "activity-draft", message: "결재 연습 활동 만들어 줘", academyId: "demo" })
    ).toBeNull();
  });

  test("점검 칩에 새 글을 쓰라는 말은 점검하지 않고 에이전트로 넘긴다(#2349)", async () => {
    const refused = await lockedChipRefusal({ skillId: "document-review", message: "[Muse 시험] 학부모 설명회 안내문 써 줘. 12월 30일 오후 2시 강당", academyId: "demo", userId: "t1", role: "teacher" });
    expect(refused).toMatchObject({ blocked: "write", handoff: true });
    expect(refused.text).toContain("에이전트로 이어서 할까요?");
    // 점검하라는 말은 칩이 한다.
    expect(await lockedChipRefusal({ skillId: "document-review", message: "이 안내문 맞춤법 봐 줘", academyId: "demo", userId: "t1", role: "teacher" })).toBeNull();
    expect(await lockedChipRefusal({ skillId: "document-review", message: "문서 점검해 줘", academyId: "demo", userId: "t1", role: "teacher" })).toBeNull();
  });

  test("점검 칩에 기안을 쓰라는 말은 응답 칩을 권하는 넘김으로(#2385)", async () => {
    const refused = await lockedChipRefusal({ skillId: "document-review", message: "[Muse 시험] 휴가 기안 4칸 채워서 써 줘. 12월 24일 하루, 가족 행사", academyId: "demo", userId: "t1", role: "teacher" });
    expect(refused).toMatchObject({ blocked: "write", handoff: true, offerSkill: "form-response-draft" });
    expect(refused.text).not.toContain("바로가기");
    // 기안을 점검하라는 말은 칩이 한다.
    expect(await lockedChipRefusal({ skillId: "document-review", message: "이 기안 맞춤법 봐 줘", academyId: "demo", userId: "t1", role: "teacher" })).toBeNull();
  });
});
