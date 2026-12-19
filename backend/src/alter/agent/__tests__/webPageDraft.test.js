import { WEB_DOC_TYPE, isWebDocDraft, outsideFiles, proseField, webPageFrom } from "../../core/webPage.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";
import makeWebApp from "../../tools/defs/makeWebApp.tool.js";
import { reviewTarget } from "../reviewDraft.js";
import { inlineShortDraft } from "../inlineDraft.js";
import { polishDraft } from "../outputCheck.js";

const GAME = `<!doctype html>
<html><head><title>스네이크 게임</title><style>body{margin:0}</style></head>
<body><h1>스네이크 게임</h1><canvas id="c"></canvas><button>새 게임</button>
<script>const c = document.getElementById("c"); /* 먹이를 먹으면 점수가 올라가요 */</script>
</body></html>`;

describe("웹 문서 판별(2026-12-18 시험 서버: 스네이크 게임이 '일반 문서' 카드로 글자만 보임)", () => {
  test("문서 전체 틀이나 스크립트가 있는 HTML은 웹 페이지다", () => {
    expect(webPageFrom(GAME)).toBe(GAME);
    expect(webPageFrom(`\`\`\`html\n${GAME}\n\`\`\``)).toBe(GAME);
    expect(webPageFrom("<div>점수: 0</div><script>let s = 0;</script>")).toContain("<script>");
  });

  test("마크다운 문서, 표만 있는 HTML, 글 사이의 코드 블록은 웹 페이지가 아니다", () => {
    expect(webPageFrom("# 수업 계획안\n\n- 1차시: 도입")).toBeNull();
    expect(webPageFrom("<table><tr><td>1차시</td></tr></table>")).toBeNull();
    expect(webPageFrom(`게임 설명입니다.\n\n\`\`\`html\n${GAME}\n\`\`\``)).toBeNull();
    expect(webPageFrom("")).toBeNull();
  });

  test("글 손질 칸은 웹 문서에 없다", () => {
    expect(proseField({ kind: "document", docType: "general", content: "x" })).toBe("content");
    expect(proseField({ kind: "activity", description: "x" })).toBe("description");
    expect(proseField({ kind: "document", docType: WEB_DOC_TYPE, content: GAME })).toBeNull();
    expect(proseField(null)).toBeNull();
  });
});

describe("게임은 웹 앱 도구가 웹 문서로 만든다(종류는 도구가 정함)", () => {
  test("make_web_app: HTML 페이지는 docType web, 코드 블록은 벗긴다", async () => {
    const result = await makeWebApp.handler({ userMessage: "스네이크 게임 만들어줘", turnFacts: {} }, { title: "스네이크 게임", html: `\`\`\`html\n${GAME}\n\`\`\`` });
    expect(result.draft).toEqual({ kind: "document", title: "스네이크 게임", content: GAME, docType: WEB_DOC_TYPE, writeMode: "create" });
    expect(isWebDocDraft(result.draft)).toBe(true);
    expect(result.summary).toContain("실행하기");
  });

  test("바깥 파일을 부른 페이지는 한 번 돌려보내 한 파일로 다시 쓰게 한다(막힌 창은 바깥 파일을 못 읽음)", async () => {
    const outside = '<!doctype html><html><body><script src="https://cdn.example/p5.js"></script><script>go()</script></body></html>';
    expect(outsideFiles(outside)).toHaveLength(1);
    expect(outsideFiles(GAME)).toHaveLength(0);
    const turnFacts = {};
    const first = await makeWebApp.handler({ userMessage: "게임 만들어줘", turnFacts }, { title: "게임", html: outside });
    expect(first.redo).toBe(true);
    expect(first.draft).toBeUndefined();
    const second = await makeWebApp.handler({ userMessage: "게임 만들어줘", turnFacts }, { title: "게임", html: outside });
    expect(second.draft.docType).toBe(WEB_DOC_TYPE);
  });

  test("write_document는 일반 문서만 만든다", async () => {
    const result = await writeDocument.handler(
      { userMessage: "공개수업 안내문 써 줘" },
      { title: "공개수업 안내", content: "학부모님께 공개수업을 안내합니다." }
    );
    expect(result.draft.docType).toBe("general");
  });
});

describe("글 손질은 웹 문서 코드를 건드리지 않는다", () => {
  const draft = { kind: "document", title: "스네이크 게임", content: GAME, docType: WEB_DOC_TYPE, writeMode: "create" };

  test("검토·짧은 글 답 바꾸기·날짜 손질에서 빠진다", () => {
    expect(reviewTarget(draft)).toBeNull();
    expect(inlineShortDraft({ ...draft, content: "<script>let s=0</script>" }, "한 줄로 게임 만들어 줘")).toBeNull();
    expect(polishDraft(draft, { now: new Date("2026-12-18T00:00:00Z") })).toBe(draft);
  });
});
