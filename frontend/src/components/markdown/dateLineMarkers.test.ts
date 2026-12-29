import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { protectDateLines } from "./dateLineMarkers";
import { preprocessMarkdownForViewer } from "./preprocessMarkdownForViewer";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const open = (content: string) => new Editor({ extensions: createMarkdownExtensions({ editable: true } as any), content });
const itemsOf = (html: string) => {
  const box = document.createElement("div");
  box.innerHTML = html;
  return Array.from(box.querySelectorAll("li")).map((li) => li.textContent);
};

describe("줄 첫머리 날짜(#2935)", () => {
  test("번호 목록 항목의 날짜가 목록으로 갈라지지 않고, 저장했다 다시 열어도 같다", () => {
    const items = ["관련: 교육과정운영계획", "2027. 6. 18.(금) 시상 물품 구입을 품의합니다."];
    const editor = open(`1. ${items[0]}\n2. ${items[1]}`);
    expect(itemsOf(editor.getHTML())).toEqual(items);
    const again = open(serializeEditorMarkdown(editor));
    expect(itemsOf(again.getHTML())).toEqual(items);
  });

  test("문단·글머리·해 없는 날짜도 지키고, 진짜 번호 목록은 그대로 둔다", () => {
    expect(open("2027. 6. 18.(금) 개최").getHTML()).not.toContain("<ol");
    expect(itemsOf(open("- 2027. 6. 18. 개최\n- 6. 21.(월) 정리").getHTML())).toEqual(["2027. 6. 18. 개최", "6. 21.(월) 정리"]);
    expect(itemsOf(open("1. 2. 3. 순서").getHTML()).length).toBeGreaterThan(1);
    expect(protectDateLines("1. 가\n2. 나\n10. 12명 참가")).toBe("1. 가\n2. 나\n10. 12명 참가");
  });

  test("보는 화면은 태그나 「<」가 함께 있어도 날짜를 지킨다", () => {
    for (const before of ["글<br>", "> [!note] 알림\n> 둘\n", "3 < 5"])
      for (const escapeRawHtml of [true, false]) expect(preprocessMarkdownForViewer(`${before}\n2027. 4. 5.(월)`, { escapeRawHtml })).toMatch(/2027&#46; 4\. 5\.\(월\)$/);
    expect(preprocessMarkdownForViewer("글<br>\n`2027. 4. 5.`")).toContain("`2027. 4. 5.`");
  });

  test("코드 울타리 안은 바꾸지 않는다", () => {
    const code = "```\n2027. 6. 18.\n```";
    expect(protectDateLines(code)).toBe(code);
  });
});
