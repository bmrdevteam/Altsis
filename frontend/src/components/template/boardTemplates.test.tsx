/**
 * 보드 문서·보드 템플릿의 미리 보기(#2822): 본문에서 줄을 뽑고, 보드는 담긴 활동·문서를, 문서는 본문을 그린다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import { TTemplateDetail } from "types/template";
import { boardTemplateRows, renderBoardTemplate } from "./boardTemplates";
import { groupLabel, groupOf, groupTemplates } from "./templateGroups";

jest.mock("components/markdown/MarkdownViewer", () => ({
  __esModule: true,
  default: ({ content }: { content: string }) => (
    <div data-testid="doc">{content}</div>
  ),
}));

const detail = (extra: Partial<TTemplateDetail>): TTemplateDetail => ({
  _id: "t1",
  kind: "board",
  title: "동아리 보드",
  scope: "school",
  version: 1,
  payload: {},
  ...extra,
});

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await i18n.changeLanguage("ko");
});

const payload = {
  name: "동아리 보드",
  activities: [{ title: "강의실 신청" }, { title: "활동 일지" }],
  posts: [{ title: "동아리 소개" }],
};

describe("줄 뽑기", () => {
  it("보드는 담긴 활동과 문서의 이름을 갈래와 함께 뽑는다", () => {
    expect(
      boardTemplateRows(payload, "board").map((row) => [row.label, row.meta]),
    ).toEqual([
      ["강의실 신청", "활동"],
      ["활동 일지", "활동"],
      ["동아리 소개", "문서"],
    ]);
  });

  it("담긴 것이 없거나 본문 조각이 비어도 던지지 않는다. 보드 문서는 줄이 없다", () => {
    expect(boardTemplateRows({}, "board")).toEqual([]);
    expect(boardTemplateRows(undefined, "board")).toEqual([]);
    expect(
      boardTemplateRows({ title: "소개", content: "글" }, "boardPost"),
    ).toEqual([]);
  });

  it("영어 화면에서는 갈래 이름이 영어다", async () => {
    await i18n.changeLanguage("en");
    expect(boardTemplateRows(payload, "board").map((row) => row.meta)).toEqual([
      "Activities",
      "Activities",
      "Docs",
    ]);
  });
});

describe("묶음", () => {
  it("보드 문서와 보드는 종류가 곧 묶음이고 맨 뒤에 놓인다", () => {
    const board = detail({});
    const post = detail({ _id: "t2", kind: "boardPost" });
    expect(groupOf(board)).toBe("board");
    expect(groupLabel("boardPost")).toBe("문서");
    expect(groupLabel("board")).toBe("보드");
    expect(
      groupTemplates([
        board,
        post,
        detail({ _id: "t3", kind: "boardActivity" }),
      ]).map((section) => section.group),
    ).toEqual(["etc", "boardPost", "board"]);
  });
});

describe("미리 보기", () => {
  it("보드: 활동과 문서를 갈래마다 수와 함께 보여 준다", () => {
    act(() => root.render(<>{renderBoardTemplate(detail({ payload }))}</>));
    const sections = Array.from(container.querySelectorAll("section"));
    expect(
      sections.map((section) => section.getAttribute("aria-label")),
    ).toEqual(["활동", "문서"]);
    expect(
      sections.map((section) =>
        Array.from(section.querySelectorAll("li")).map((li) => li.textContent),
      ),
    ).toEqual([["강의실 신청", "활동 일지"], ["동아리 소개"]]);
  });

  it("보드 문서: 본문을 보여 준다", async () => {
    await act(async () =>
      root.render(
        <>
          {renderBoardTemplate(
            detail({
              kind: "boardPost",
              payload: { title: "소개", content: "# 동아리 소개" },
            }),
          )}
        </>,
      ),
    );
    expect(container.querySelector('[data-testid="doc"]')?.textContent).toBe(
      "# 동아리 소개",
    );
  });

  it("다른 종류는 그리지 않는다(공용 창의 두 보기를 쓴다)", () => {
    expect(
      renderBoardTemplate(detail({ kind: "boardActivity" })),
    ).toBeUndefined();
  });
});
