// 안내 문서 언어판: 문서 폴더 → 묶음(frontend/scripts/guideDocsBundle.js) → Alter 검색 → 도구까지 한 길을 임시 폴더의 작은 문서로 돈다.
// 저장소에는 영어 문서를 두지 않는다(한국어가 안정된 뒤 만든다). 화면 쪽 같은 길은 frontend/src/pages/guide/guideLocale.test.ts.
import fs from "fs";
import os from "os";
import path from "path";
import guideBundle from "../../../frontend/scripts/guideDocsBundle.js";
import * as shippedBundle from "../../src/data/guideDocs.generated.js";
import { createGuideSearch, retrieveAlterGuide } from "../../src/services/alterGuideRetrieve.js";
import tool from "../../src/alter/tools/defs/searchProductGuide.tool.js";

const { collectGuideDocs, guideSourceHash, isAlterGuideKey } = guideBundle;

const KO = {
  "INDEX.md": "# Altsis 공식 문서\n\n안내 목록.\n",
  "user-guide/approval.md": "# 결재\n\n## 결재 올리기\n보드의 양식에서 결재 요청을 누릅니다.\n\n## 결재 보기\n결재 보기에서 승인하거나 반려합니다.\n",
  "user-guide/calendar.md": "# 일정\n\n## 일정 만들기\n캘린더에서 날짜를 눌러 일정을 만듭니다. Google 캘린더와 연결할 수 있습니다.\n",
};
const EN_APPROVAL = "# Approval\n\n## Request approval\nOpen the form on a board and choose Request approval.\n\n## Review requests\nApprove or reject each request in the approval view.\n";

const bundleFrom = (english = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "alter-guide-locale-"));
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  for (const [key, text] of Object.entries(KO)) put(`documentation/${key}`, text);
  for (const [key, text] of Object.entries(english)) put(`documentation/en/${key}`, `<!-- guide-source-ko: sha256-${guideSourceHash(KO[key])} -->\n${text}`);
  const { docs, localized } = collectGuideDocs({ repoRoot: root, only: isAlterGuideKey });
  return { docs, localized };
};

const QUERIES = ["결재 보기에서 승인하려면", "일정 만들기", "how do I request approval", "Google calendar", "Altsis 안내"];

describe("안내 검색의 언어판", () => {
  const plain = createGuideSearch(bundleFrom());
  const withEnglish = createGuideSearch(bundleFrom({ "user-guide/approval.md": EN_APPROVAL }));

  test("한국어 턴은 영어판이 생겨도 글자까지 같다", () => {
    for (const query of QUERIES) {
      for (const locale of [undefined, "ko"]) {
        expect(withEnglish.retrieveAlterGuide({ query, auth: "teacher", locale, wholeSections: true })).toEqual(
          plain.retrieveAlterGuide({ query, auth: "teacher", wholeSections: true })
        );
        expect(withEnglish.guideHeadings({ auth: "teacher", locale })).toBe(plain.guideHeadings({ auth: "teacher" }));
        expect([...withEnglish.guideTermWeights({ query, auth: "teacher", locale })]).toEqual([...plain.guideTermWeights({ query, auth: "teacher" })]);
      }
    }
  });

  test("영어판이 하나도 없으면 영어 턴도 한국어 턴과 같다(지금의 저장소)", () => {
    for (const query of QUERIES) {
      expect(plain.retrieveAlterGuide({ query, auth: "teacher", locale: "en", wholeSections: true })).toEqual(
        plain.retrieveAlterGuide({ query, auth: "teacher", wholeSections: true })
      );
    }
    // 실제 묶음: 영어판이 없는 문서는 영어 턴에도 한국어 턴과 같은 것이 온다.
    const translated = new Set(Object.keys(shippedBundle.GUIDE_DOCS_BY_LOCALE?.en || {}));
    for (const query of ["결재 보기에서 일괄 승인하려면", "문서 미리보기 어떻게 하나요", "Alter DM", "how do I print a document"]) {
      const ko = retrieveAlterGuide({ query, auth: "teacher", wholeSections: true });
      const en = retrieveAlterGuide({ query, auth: "teacher", wholeSections: true, locale: "en" });
      if (!translated.size) expect(en).toEqual(ko);
    }
  });

  test("영어 턴: 영어판이 있는 문서는 영어판을, 없는 문서는 한국어판을 준다", () => {
    const approval = withEnglish.retrieveAlterGuide({ query: "how do I request approval", auth: "teacher", locale: "en", wholeSections: true });
    expect(approval[0].key).toBe("user-guide/approval.md");
    expect(approval[0].title).toBe("Approval · 조각 1");
    expect(approval[0].content).toContain("choose Request approval");
    expect(approval[0].content).not.toMatch(/[가-힣]/);
    expect(approval[0].content).not.toContain("guide-source-ko");
    // 같은 문서가 두 언어로 거듭 나오지 않는다.
    expect(approval.filter((hit) => hit.key === "user-guide/approval.md").every((hit) => !/[가-힣]/.test(hit.content))).toBe(true);

    const calendar = withEnglish.retrieveAlterGuide({ query: "Google calendar", auth: "teacher", locale: "en", wholeSections: true });
    expect(calendar[0].key).toBe("user-guide/calendar.md");
    expect(calendar[0].content).toContain("캘린더에서 날짜를 눌러");
    // 영어판이 없을 때 영어 질문에 걸리던 것은 그대로 걸린다(나빠지지 않는다).
    expect(calendar).toEqual(plain.retrieveAlterGuide({ query: "Google calendar", auth: "teacher", wholeSections: true }));
  });

  test("영어 턴에 한국어로 쓴 검색어는 한국어판에서 찾는다(전보다 덜 찾지 않는다)", () => {
    const hits = withEnglish.retrieveAlterGuide({ query: "결재 보기에서 승인하려면", auth: "teacher", locale: "en", wholeSections: true });
    expect(hits.map((hit) => hit.key)).toContain("user-guide/approval.md");
    expect(hits.find((hit) => hit.key === "user-guide/approval.md").content).toContain("결재 보기에서 승인하거나");
  });

  test("영어 턴의 제목·낱말 무게는 두 판을 함께 본다", () => {
    const headings = withEnglish.guideHeadings({ auth: "teacher", locale: "en" });
    expect(headings).toContain("Request approval");
    expect(headings).toContain("결재 올리기");
    expect(withEnglish.guideTermWeights({ query: "request approval", auth: "teacher", locale: "en" }).size).toBeGreaterThan(0);
    expect(withEnglish.guideTermWeights({ query: "request approval", auth: "teacher" }).size).toBe(0);
  });

  test("도구: 답할 언어(ctx.replyLanguage)가 영어면 영어판 발췌를 준다", async () => {
    const ask = (query, replyLanguage) => tool.handler({ user: { auth: "teacher" }, replyLanguage, deps: withEnglish }, { query });
    const english = await ask("how do I request approval", "en");
    expect(english.hits[0].doc).toBe("user-guide/approval.md");
    expect(english.hits[0].title).toBe("Approval");
    expect(english.hits[0].excerpt).toContain("choose Request approval");
    expect(english.hits[0].onlyMentioned).toBeUndefined();
    // 한국어 턴·언어를 모르는 호출(MCP 등)은 한국어판이다.
    for (const language of ["ko", undefined]) {
      const korean = await ask("결재 올리기", language);
      expect(korean.hits[0].title).toBe("결재");
      expect(korean.hits[0].excerpt).toContain("결재 요청을 누릅니다");
    }
    // 일본어처럼 그 언어판 묶음이 없는 언어는 한국어판이다.
    expect((await ask("결재 올리기", "ja")).hits[0].excerpt).toContain("결재 요청을 누릅니다");
  });
});
