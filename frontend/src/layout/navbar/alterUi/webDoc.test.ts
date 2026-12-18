import {
  WEB_DOC_CSP,
  WEB_DOC_MAX_BYTES,
  WEB_DOC_SANDBOX,
  canRunWebDoc,
  codeLines,
  isWebDocDismissed,
  lockDownHtml,
  setWebDocDismissed,
  sidePlace,
  splitWebDocs,
  utf8Bytes,
  webDocFromDraft,
  webDocFileName,
  webDocId,
} from "./webDoc";

const PAGE = `<!doctype html>
<html lang="ko">
<head><title>테트리스</title></head>
<body><canvas id="board"></canvas><script>let score = 0;</script></body>
</html>`;

describe("Alter 답에서 웹 문서 찾기", () => {
  it("html 페이지 블록을 글 사이에서 떼어 웹 문서로 만든다", () => {
    const parts = splitWebDocs(`테트리스를 만들었어요.\n\n\`\`\`html\n${PAGE}\n\`\`\`\n\n방향키로 움직여요.`);
    expect(parts.map((part) => part.type)).toEqual(["text", "doc", "text"]);
    const doc = parts[1].type === "doc" ? parts[1].doc : null;
    expect(doc?.title).toBe("테트리스");
    expect(doc?.kind).toBe("html");
    expect(doc?.source).toBe(PAGE);
    expect(doc?.html).toBe(PAGE);
  });

  it("태그 한두 줄 예시는 웹 문서가 아니라 코드로 둔다", () => {
    const text = "굵게 쓰려면\n\n```html\n<b>굵게</b>\n```";
    expect(splitWebDocs(text)).toEqual([{ type: "text", text }]);
  });

  it("아직 닫히지 않은 블록(쓰는 중)은 실행할 문서로 보지 않는다", () => {
    const text = `만드는 중\n\n\`\`\`html-app\n<script>alert(1)</script>`;
    expect(splitWebDocs(text)).toEqual([{ type: "text", text }]);
  });

  it("html-app·canvas 블록도 웹 문서로 만들고, 완성된 문서로 감싼다", () => {
    const parts = splitWebDocs("```html-app:500\n<h1>퀴즈</h1><script>go()</script>\n```");
    expect(parts).toHaveLength(1);
    const doc = parts[0].type === "doc" ? parts[0].doc : null;
    expect(doc?.kind).toBe("html-app");
    expect(doc?.title).toBe("퀴즈");
    expect(doc?.html).toContain("<script>go()</script>");
    expect(doc?.html.toLowerCase()).toContain("<!doctype html>");
  });

  it("웹 문서가 여럿이면 각각 카드가 된다", () => {
    const one = "```html\n<script>a()</script>\n```";
    expect(splitWebDocs(`${one}\n\n가운데\n\n${one}`).map((part) => part.type)).toEqual(["doc", "text", "doc"]);
  });
});

describe("막힌 창 경계", () => {
  it("실행 창에는 스크립트 권한만 주고 같은 출처·양식·팝업·맨 위 창 이동은 주지 않는다", () => {
    expect(WEB_DOC_SANDBOX).toBe("allow-scripts");
  });

  it("바깥 통신과 외부 파일을 막는 규칙을 문서 맨 앞(doctype 바로 뒤)에 끼운다", () => {
    const locked = lockDownHtml(PAGE);
    expect(locked.startsWith(`<!doctype html><meta http-equiv="Content-Security-Policy" content="${WEB_DOC_CSP}">`)).toBe(true);
    expect(WEB_DOC_CSP).toContain("default-src 'none'");
    expect(WEB_DOC_CSP).toContain("connect-src 'none'");
    expect(WEB_DOC_CSP).toContain("form-action 'none'");
    expect(WEB_DOC_CSP).not.toContain("https:");
  });

  it("앞에 주석이 있거나 doctype이 없어도 규칙이 첫 요소가 된다", () => {
    expect(lockDownHtml("<!-- 메모 --><p>안녕</p>")).toBe(
      `<!-- 메모 --><meta http-equiv="Content-Security-Policy" content="${WEB_DOC_CSP}"><p>안녕</p>`
    );
    expect(lockDownHtml("<script>x()</script>").startsWith("<meta http-equiv=")).toBe(true);
  });

  it("300KB가 넘는 문서는 실행하지 않는다", () => {
    expect(canRunWebDoc({ html: "<p>a</p>", bytes: 8 })).toBe(true);
    expect(canRunWebDoc({ html: "<p>a</p>", bytes: WEB_DOC_MAX_BYTES + 1 })).toBe(false);
    expect(utf8Bytes("가a")).toBe(4);
  });
});

describe("웹 문서 카드 도우미", () => {
  it("받는 파일 이름에서 파일 이름에 못 쓰는 글자를 뺀다", () => {
    expect(webDocFileName('테트리스: "새" 판/2')).toBe("테트리스 새 판2.html");
    expect(webDocFileName("")).toBe("웹 문서.html");
  });

  it("아주 긴 코드는 앞부분만 보여 주고 남은 줄 수를 알린다", () => {
    const { lines, hidden } = codeLines(Array.from({ length: 3005 }, (_, i) => `line ${i}`).join("\n"));
    expect(lines).toHaveLength(3000);
    expect(hidden).toBe(5);
  });

  it("넓은 PC 화면에서는 Alter 창 왼쪽에 옆 칸 자리를 잡고, 좁으면 잡지 않는다", () => {
    expect(sidePlace({ left: 1100, top: 64, height: 700 }, 1500)).toEqual({ top: 64, height: 700, width: 760, left: 328 });
    expect(sidePlace({ left: 300, top: 64, height: 700 }, 1500)).toBeNull();
    expect(sidePlace({ left: 1100, top: 64, height: 700 }, 800)).toBeNull();
  });

  it("버린 문서는 이 기기에 기억하고, 다시 보기로 되돌린다", () => {
    window.localStorage.clear();
    const id = webDocId({ source: "<script>a()</script>" });
    expect(isWebDocDismissed(id)).toBe(false);
    setWebDocDismissed(id, true);
    expect(isWebDocDismissed(id)).toBe(true);
    setWebDocDismissed(id, false);
    expect(isWebDocDismissed(id)).toBe(false);
  });

  it("문서 초안이 HTML 페이지이면 웹 문서다(2026-12-18 스네이크 게임이 일반 문서 카드로 글자만 보임)", () => {
    const page = "<!doctype html><html><body><h1>뱀</h1><canvas></canvas><script>start()</script></body></html>";
    const web = webDocFromDraft({ title: "스네이크 게임", content: page, docType: "web" });
    expect(web?.title).toBe("스네이크 게임");
    expect(web?.html).toBe(page);
    expect(webDocFromDraft({ title: "예전 초안", content: page, docType: "general" })?.kind).toBe("html");
    expect(webDocFromDraft({ title: "감싼 초안", content: "```html\n" + page + "\n```" })?.html).toBe(page);
  });

  it("마크다운·표 문서 초안은 웹 문서가 아니다", () => {
    expect(webDocFromDraft({ title: "계획안", content: "# 수업 계획안\n\n- 1차시", docType: "general" })).toBeNull();
    expect(webDocFromDraft({ title: "표", content: "<table><tr><td>1</td></tr></table>", docType: "general" })).toBeNull();
    expect(webDocFromDraft({ title: "빈", content: "", docType: "web" })).toBeNull();
  });
});
