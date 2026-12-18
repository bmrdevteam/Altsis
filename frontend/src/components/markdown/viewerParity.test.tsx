/**
 * 보기 화면 합치기 전후 비교.
 * 같은 견본을 예전 보기(react-markdown, node로 따로 실행)와 새 보기(편집기와 같은 읽기 전용 TipTap)로 그려
 * 보이는 글자와 주요 요소 수가 같은지 본다. 달라도 되는 점은 아래 KNOWN에 까닭과 함께 적는다.
 */
import { render, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync } from "fs";
import { join, resolve } from "path";
import { spawnSync } from "child_process";
import MarkdownWysiwygView from "./MarkdownWysiwygView";
import { preprocessCallouts } from "./extensions/callout";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const FRONTEND = resolve(__dirname, "../../..");
const FIXTURES = join(__dirname, "__fixtures__/roundtrip");
const LEGACY_SCRIPT = join(__dirname, "__fixtures__/legacyViewerHtml.mjs");

const SELECTORS: Record<string, string> = {
  heading: "h1,h2,h3,h4,h5,h6",
  table: "table",
  cell: "th,td",
  listItem: "li",
  checkbox: "input[type=checkbox]",
  callout: ".md-callout",
  math: ".katex",
  code: "pre",
  strong: "strong,b",
  em: "em,i",
};

/** 예전 보기와 달라도 되는 점. 견본 이름 → 까닭 */
const KNOWN: Record<string, string> = {
  // 예전 보기는 react-markdown 8과 remark-math 6이 맞지 않아 $$ 블록 수식이 있으면 글 전체를 그리지 못한다.
  "05-math-code.md": "legacy-crash",
  // 예전 보기는 그림·유튜브·임베드를 따로 그리고(node 스크립트에는 없다), 새 보기는 임베드에 머리줄 이름이 붙는다.
  "06-media.md": "media-label",
};

const renderLegacy = (md: string) => {
  const run = spawnSync(process.execPath, [LEGACY_SCRIPT], {
    cwd: FRONTEND,
    input: preprocessCallouts(md),
    encoding: "utf8",
  });
  const el = document.createElement("div");
  el.innerHTML = run.stdout;
  return { el, ok: run.status === 0 };
};

const renderNew = async (md: string) => {
  const view = render(<MarkdownWysiwygView content={md} />);
  await waitFor(() => expect(view.container.querySelector(".ProseMirror")).not.toBeNull());
  await new Promise((r) => setTimeout(r, 30));
  return view;
};

const counts = (el: Element) =>
  Object.fromEntries(
    Object.entries(SELECTORS).map(([key, sel]) => [key, el.querySelectorAll(sel).length])
  );
const visibleText = (el: Element) => (el.textContent || "").replace(/\s+/g, "");

const fixtures = readdirSync(FIXTURES).filter((f) => f.endsWith(".md")).sort();

describe("게시글 보기 합치기: 예전 보기와 새 보기 비교", () => {
  test.each(fixtures.filter((f) => !KNOWN[f]))("%s 글자와 요소 수가 같다", async (file) => {
    const md = readFileSync(join(FIXTURES, file), "utf8");
    const legacy = renderLegacy(md);
    expect(legacy.ok).toBe(true);
    const view = await renderNew(md);
    const next = view.container.querySelector(".ProseMirror")!;
    expect(visibleText(next)).toBe(visibleText(legacy.el));
    expect(counts(next)).toEqual(counts(legacy.el));
    view.unmount();
  });

  test("블록 수식이 있는 글: 예전 보기는 못 그리고, 새 보기는 수식과 코드를 모두 그린다", async () => {
    const md = readFileSync(join(FIXTURES, "05-math-code.md"), "utf8");
    expect(renderLegacy(md).ok).toBe(false);
    const view = await renderNew(md);
    const next = view.container.querySelector(".ProseMirror")!;
    expect(next.querySelectorAll(".katex")).toHaveLength(4);
    expect(next.querySelectorAll("pre")).toHaveLength(2);
    expect(next.querySelector("[title='더블클릭하여 편집']")).toBeNull();
    view.unmount();
  });

  test("그림·유튜브·임베드: 새 보기도 셋 다 그린다", async () => {
    const md = readFileSync(join(FIXTURES, "06-media.md"), "utf8");
    const view = await renderNew(md);
    const next = view.container.querySelector(".ProseMirror")!;
    expect(next.querySelector("img[src='https://example.com/logo.png']")).not.toBeNull();
    expect(next.querySelector("iframe[src*='youtube']")).not.toBeNull();
    expect(next.querySelector("iframe[src='https://example.com/embed-page']")).not.toBeNull();
    expect(visibleText(next)).toContain("자료");
    view.unmount();
  });

  test("멘션은 칩으로, 맨 주소는 링크로 그린다", async () => {
    const md = "@[홍길동](user123) 선생님, https://example.com 참고해 주세요.";
    const view = await renderNew(md);
    const next = view.container.querySelector(".ProseMirror")!;
    expect(next.querySelector(".mention-chip")?.textContent).toBe("@홍길동");
    expect(next.querySelector("a[href='https://example.com']")).not.toBeNull();
    view.unmount();
  });
});
