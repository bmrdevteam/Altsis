// 안내 문서 언어판(화면 쪽): 문서 폴더 → 묶음(scripts/guideDocsBundle.js) → 화면 함수까지 한 길을 임시 폴더의 작은 문서로 돈다.
// 저장소에는 영어 문서를 두지 않는다. Alter 쪽 같은 길은 backend/tests/services/alterGuideLocale.test.js.
import fs from "fs";
import os from "os";
import path from "path";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "./guideDocs.generated";
import { guideDocsFor } from "./guideLocale";
import {
  allowedGuideSet,
  guideDocTitle,
  parseGuideToc,
  rewriteGuideMarkdownLinks,
} from "./guidePath";

const { collectGuideDocs, guideSourceHash } = require("../../../scripts/guideDocsBundle");

const KO: Record<string, string> = {
  "INDEX.md":
    "# Altsis 공식 문서\n\n## [사용자 가이드](./user-guide/README.md)\n\n| 문서 | 설명 |\n|---|---|\n| [문서](./user-guide/docs.md) | 문서 메뉴 |\n| [보드](./user-guide/boards.md) | 보드 |\n",
  "user-guide/README.md": "# 사용자 가이드\n",
  "user-guide/docs.md": "# 문서\n\n[보드](./boards.md#할-일)에서 엽니다.\n",
  "user-guide/boards.md": "# 보드\n\n보드 안내.\n",
};
const EN_DOCS = "# Documents\n\nOpen it from [Boards](./boards.md#할-일).\n";

const bundleFrom = (english: Record<string, string> = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guide-locale-"));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  for (const [key, text] of Object.entries(KO)) put(`documentation/${key}`, text);
  for (const [key, text] of Object.entries(english)) {
    put(`documentation/en/${key}`, `<!-- guide-source-ko: sha256-${guideSourceHash(KO[key])} -->\n${text}`);
  }
  return collectGuideDocs({ repoRoot: root }) as {
    docs: Record<string, string>;
    localized: Record<string, Record<string, string>>;
  };
};

describe("화면 언어에 맞는 안내 문서", () => {
  test("영어판이 없으면 영어 화면도 한국어 문서 그대로다(지금의 저장소)", () => {
    const { docs, localized } = bundleFrom();
    expect(localized).toEqual({});
    expect(guideDocsFor("en", docs, localized)).toBe(docs);
    expect(guideDocsFor("ko", docs, localized)).toBe(docs);
    // 실제 묶음: 영어판이 없는 문서는 어느 언어에서도 한국어 문서와 글자까지 같다.
    const english = GUIDE_DOCS_BY_LOCALE.en || {};
    const shown = guideDocsFor("en", GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE);
    expect(Object.keys(shown)).toEqual(Object.keys(GUIDE_DOCS));
    for (const key of Object.keys(GUIDE_DOCS)) {
      if (english[key] === undefined) expect(shown[key]).toBe(GUIDE_DOCS[key]);
    }
    expect(guideDocsFor("ko", GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE)).toBe(GUIDE_DOCS);
  });

  test("영어 화면: 영어판이 있는 문서만 영어로, 나머지는 한국어로 보인다", () => {
    const { docs, localized } = bundleFrom({ "user-guide/docs.md": EN_DOCS });
    const shown = guideDocsFor("en", docs, localized);
    expect(Object.keys(shown)).toEqual(Object.keys(docs));
    expect(shown["user-guide/docs.md"]).toBe(EN_DOCS);
    expect(shown["user-guide/docs.md"]).not.toContain("guide-source-ko");
    expect(guideDocTitle(shown["user-guide/docs.md"])).toBe("Documents");
    expect(shown["user-guide/boards.md"]).toBe(KO["user-guide/boards.md"]);
    expect(shown["INDEX.md"]).toBe(KO["INDEX.md"]);
    // 한국어 화면은 영어판이 생겨도 그대로다.
    expect(guideDocsFor("ko", docs, localized)).toBe(docs);
    expect(guideDocsFor(undefined, docs, localized)).toBe(docs);
  });

  test("주소·목차·문서 사이 링크는 언어와 무관하게 같은 키다", () => {
    const { docs, localized } = bundleFrom({ "user-guide/docs.md": EN_DOCS });
    const allowed = allowedGuideSet(docs);
    const shown = guideDocsFor("en", docs, localized);
    expect(allowedGuideSet(shown)).toEqual(allowed);
    expect(Array.from(allowed).some((key) => key.startsWith("en/"))).toBe(false);
    // 영어판 안의 상대 링크도 한국어 문서와 같은 길로 풀린다.
    expect(rewriteGuideMarkdownLinks(shown["user-guide/docs.md"], "user-guide/docs.md", allowed, "/guide")).toBe(
      "# Documents\n\nOpen it from [Boards](/guide?doc=user-guide%2Fboards#할-일).\n"
    );
    expect(rewriteGuideMarkdownLinks(docs["user-guide/docs.md"], "user-guide/docs.md", allowed, "/guide")).toContain(
      "(/guide?doc=user-guide%2Fboards#할-일)"
    );
    const keysOf = (index: string) =>
      parseGuideToc(index, allowed).flatMap((section) => [section.key, ...section.items.map((item) => item.key)]);
    expect(keysOf(shown["INDEX.md"])).toEqual(["user-guide/README.md", "user-guide/docs.md", "user-guide/boards.md"]);
  });
});
