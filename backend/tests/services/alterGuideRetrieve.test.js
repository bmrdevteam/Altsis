import { GUIDE_DOCS } from "../../src/data/guideDocs.generated.js";
import {
  guideKeysForAuth,
  guideTermWeights,
  sectionForChunk,
  retrieveAlterGuide,
  titleFromGuideMarkdown,
} from "../../src/services/alterGuideRetrieve.js";

describe("guideKeysForAuth", () => {
  test("교사·학생은 user-guide와 INDEX만", () => {
    const keys = guideKeysForAuth("member");
    expect(keys).toContain("INDEX.md");
    expect(keys).toContain("user-guide/docs.md");
    expect(keys.some((k) => k.startsWith("admin-guide/"))).toBe(false);
    expect(keys.some((k) => k.startsWith("getting-started/"))).toBe(false);
  });

  test("관리자는 admin-guide를 포함하고 API 문서는 없다", () => {
    const keys = guideKeysForAuth("manager");
    expect(keys).toContain("admin-guide/form-management.md");
    expect(keys.some((k) => k.startsWith("api-reference/"))).toBe(false);
  });
});

describe("retrieveAlterGuide", () => {
  test("결재 질문은 approval 안내를 찾는다", () => {
    const hits = retrieveAlterGuide({
      query: "결재 보기에서 일괄 승인하려면",
      auth: "teacher",
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.key === "user-guide/approval.md")).toBe(true);
  });

  test("문서 미리보기 질문은 docs 안내를 찾는다", () => {
    const hits = retrieveAlterGuide({
      query: "문서 미리보기 어떻게 하나요",
      auth: "teacher",
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.key === "user-guide/docs.md")).toBe(true);
  });

  test("공개 웹사이트는 아카데미 관리 안내를 찾는다", () => {
    const hits = retrieveAlterGuide({
      query: "공개 웹사이트 어떻게 게시하나요",
      auth: "admin",
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.key === "admin-guide/academy-management.md")).toBe(
      true
    );
  });

  test("API 레퍼런스 키는 결과에 없다", () => {
    const hits = retrieveAlterGuide({
      query: "보드 API",
      auth: "owner",
    });
    expect(hits.every((h) => !String(h.key).startsWith("api-reference/"))).toBe(
      true
    );
  });
});

describe("titleFromGuideMarkdown", () => {
  test("첫 제목에서 장식 문자를 뺀다", () => {
    expect(titleFromGuideMarkdown(GUIDE_DOCS["user-guide/docs.md"])).toBe(
      "문서"
    );
  });
});

describe("guide bundle", () => {
  test("developer-only setup docs are not bundled into product answers", () => {
    expect(GUIDE_DOCS["getting-started/local-dev.md"]).toBeUndefined();
    expect(GUIDE_DOCS["getting-started/quick-start.md"]).toBeTruthy();
  });
});

describe("sectionForChunk", () => {
  const doc = "# 제목\n\n머리말\n\n## 가\n\n가 첫 줄\n### 1단계: 들어가기\n메뉴를 엽니다.\n### 2단계: 쓰기\n씁니다.\n\n## 나\n\n나 본문";

  test("절 가운데서 잘린 조각은 그 절 전체로 넓힌다", () => {
    const piece = "### 2단계: 쓰기\n씁니다.";
    const out = sectionForChunk(doc, piece);
    expect(out.text).toContain("1단계: 들어가기");
    expect(out.text).toContain("2단계: 쓰기");
    expect(out.text).not.toContain("나 본문");
    expect(out.starts).toHaveLength(1);
  });

  test("절 경계를 넘은 조각은 걸친 절을 모두 담는다", () => {
    const piece = "씁니다.\n\n## 나\n\n나 본문";
    const out = sectionForChunk(doc, piece);
    expect(out.text).toContain("1단계: 들어가기");
    expect(out.text).toContain("나 본문");
    expect(out.starts).toHaveLength(2);
  });

  test("문서에서 찾지 못한 조각은 그대로 둔다", () => {
    expect(sectionForChunk(doc, "없는 글").text).toBe("없는 글");
  });
});

describe("안내 찾기 품질", () => {
  test("강의계획서 질문은 들어가는 길(1단계)과 Alter 단계를 함께 준다", () => {
    const hits = retrieveAlterGuide({
      query: "강의계획서 초안을 AI로 빨리 쓰려면",
      auth: "teacher",
      limit: 8,
      perDoc: 4,
      wholeSections: true,
    });
    const course = hits.find((h) => h.key === "user-guide/courses.md" && /4단계/.test(h.content));
    expect(course).toBeTruthy();
    expect(course.content).toContain("1단계");
    expect(course.content).toContain("수업 개설");
  });

  test("시간표는 '시간'이 아니라 '시간표'로 찾는다", () => {
    const weights = guideTermWeights({ query: "시간표 어디서 봐?", auth: "teacher" });
    expect([...weights.keys()]).toEqual(["시간표"]);
    const hits = retrieveAlterGuide({ query: "시간표 어디서 봐?", auth: "teacher", limit: 8, perDoc: 4, wholeSections: true });
    expect(hits.some((h) => /시간표 보기/.test(h.content))).toBe(true);
  });
});
