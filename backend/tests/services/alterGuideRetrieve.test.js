import { GUIDE_DOCS } from "../../src/data/guideDocs.generated.js";
import {
  guideMenu,
  readGuides,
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
    const keys = guideKeysForAuth("member", { isSchoolManager: true });
    expect(keys).toContain("admin-guide/form-management.md");
    expect(keys).toEqual(expect.arrayContaining(["getting-started/books.md", "getting-started/adoption.md"])); // 소책자·도입
    expect(keys).not.toContain("getting-started/installation.md");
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

  test("웹사이트를 물으면 보드 안내(홈페이지)를 찾는다", () => {
    const hits = retrieveAlterGuide({
      query: "공개 웹사이트 어떻게 게시하나요",
      auth: "admin",
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.key === "user-guide/boards.md")).toBe(true);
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

test("양식 묻는 말은 보드 활동 양식 안내를, 관리자가 이름 붙은 양식을 물으면 양식 관리도 함께 찾는다(2026-12-26 챗봇 3차)", () => {
  const found = (query, isSchoolManager) => retrieveAlterGuide({ query, auth: "member", isSchoolManager });
  for (const manager of [false, true]) expect(found("양식은 어떻게 만들어요?", manager)[0].content).toContain("### 양식 만들기");
  expect(found("양식은 어떻게 만들어요?", true).map((hit) => hit.key)).toContain("admin-guide/form-management.md");
  expect(found("평가 양식은 어디서 바꿔요?", true).map((hit) => hit.key)).toContain("admin-guide/form-management.md");
});

test("강의계획서 승인은 담당 교사가 상태 칸에서 한다고 안내한다", () => {
  const text = retrieveAlterGuide({ query: "강의계획서 승인은 어디서 해요?", auth: "teacher" }).map((hit) => hit.content).join("\n");
  expect(text).toContain("담당 교사가 각자");
  expect(text).not.toContain("관리자가 강의계획서를 검토");
});

test("활동의 「AI 사용」을 물으면 그 절을 제목과 함께 읽힌다", () => {
  const read = readGuides({ titles: ["활동"], query: "활동마다 AI 사용 범위를 정하려면 어떻게 해?", auth: "teacher" }).map((hit) => hit.content).join("\n");
  expect(read).toContain("### AI 사용 범위 정하기");
  expect(read).toContain("허용, 일부, 불허");
});

test("AI 대화 보관 기간은 고르는 목록에 보이고, 그 안내를 고르면 답이 든 절을 읽힌다", () => {
  const { title } = guideMenu({ auth: "admin" }).find((one) => one.title.includes("대화 보관 기간"));
  const read = readGuides({ titles: [title], query: "대화 보관 기간은 어디서 바꿔?", auth: "admin" }).map((hit) => hit.content).join("\n");
  expect(read).toContain("6개월, 1년, 3년, 「계속」");
});

test("소책자 안내는 고를 목록에 있고 설치 문서는 없다", () => {
  const menu = guideMenu({ auth: "member", isSchoolManager: true });
  expect(menu.find((one) => one.key === "getting-started/books.md")?.title).toContain("A4로 인쇄");
  expect(menu.some((one) => one.key.includes("installation"))).toBe(false);
  expect(guideMenu({ auth: "member" }).some((one) => one.key.startsWith("getting-started/"))).toBe(false);
});
