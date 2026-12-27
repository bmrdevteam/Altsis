import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import {
  announceExternalEdit,
  diffTopLevelBlocks,
  getExternalEditReview,
  REVIEW_CHANGED_CLASS,
  REVIEW_REVERT_CLASS,
} from "./extensions/externalEditReview";
import ReviewBar from "./ReviewBar";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

/** MarkdownEditor가 바깥 값을 넣는 방식 그대로(실행 취소 기록에 넣지 않는 전체 교체) */
const injectFromOutside = (editor: Editor, markdown: string) =>
  editor
    .chain()
    .command(({ tr }) => {
      tr.setMeta("addToHistory", false);
      return true;
    })
    .setContent(markdown)
    .run();

const alterRewrites = (editor: Editor, markdown: string) => {
  announceExternalEdit("Alter");
  injectFromOutside(editor, markdown);
};

const BEFORE = "# 안내\n\n첫 문단\n\n둘째 문단\n\n끝 문단";

describe("diffTopLevelBlocks", () => {
  let b: Editor;
  afterEach(() => b?.destroy());

  // 노드 비교는 같은 스키마 안에서만 뜻이 있어, 한 편집기에서 앞뒤 문서를 만든다.
  const diff = (before: string, after: string) => {
    b = open(before);
    const previous = b.state.doc;
    b.commands.setContent(after);
    return diffTopLevelBlocks(previous, b.state.doc);
  };

  const texts = (from: number, to: number) =>
    b.state.doc.textBetween(from, to, "|");
  const removedTexts = (nodes: { textContent: string }[]) =>
    nodes.map((node) => node.textContent);

  test("같은 문서는 바뀐 곳이 없다", () => {
    expect(diff(BEFORE, BEFORE)).toEqual([]);
  });

  test("가운데 블록 하나만 바뀌면 그 블록만 가리키고 원래 블록을 쥔다", () => {
    const hunks = diff(BEFORE, "# 안내\n\n첫 문단\n\n고친 문단\n\n끝 문단");
    expect(hunks).toHaveLength(1);
    expect(texts(hunks[0].from, hunks[0].to)).toBe("고친 문단");
    expect(removedTexts(hunks[0].removed)).toEqual(["둘째 문단"]);
  });

  test("떨어진 두 곳이 바뀌면 두 곳으로 나눈다", () => {
    const hunks = diff(BEFORE, "# 새 안내\n\n첫 문단\n\n둘째 문단\n\n새 끝");
    expect(hunks).toHaveLength(2);
    expect(texts(hunks[0].from, hunks[0].to)).toBe("새 안내");
    expect(texts(hunks[1].from, hunks[1].to)).toBe("새 끝");
    expect(removedTexts(hunks[1].removed)).toEqual(["끝 문단"]);
  });

  test("블록이 늘면 늘어난 블록을 한 곳으로 가리킨다", () => {
    const hunks = diff(
      BEFORE,
      "# 안내\n\n첫 문단\n\n새 하나\n\n새 둘\n\n둘째 문단\n\n끝 문단"
    );
    expect(hunks).toHaveLength(1);
    expect(texts(hunks[0].from, hunks[0].to)).toBe("새 하나|새 둘");
    expect(hunks[0].removed).toEqual([]);
  });

  test("블록이 지워지기만 한 곳은 빈 자리와 원래 블록을 쥔다", () => {
    const hunks = diff(BEFORE, "# 안내\n\n첫 문단\n\n끝 문단");
    expect(hunks).toHaveLength(1);
    expect(hunks[0].from).toBe(hunks[0].to);
    expect(removedTexts(hunks[0].removed)).toEqual(["둘째 문단"]);
  });

  test("같은 블록이 되풀이돼도 한 곳만 가리킨다", () => {
    const hunks = diff("가\n\n가", "가\n\n가\n\n가");
    expect(hunks).toHaveLength(1);
    expect(hunks[0].removed).toEqual([]);
  });
});

describe("Alter가 바꾼 문서 검토", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  const marked = () =>
    Array.from(
      editor.view.dom.querySelectorAll(`.${REVIEW_CHANGED_CLASS}`)
    ).map((el) => el.textContent);

  test("알린 뒤 통째로 바뀌면 바뀐 블록을 표시한다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, "# 안내\n\n첫 문단\n\n고친 문단\n\n끝 문단");

    const review = getExternalEditReview(editor);
    expect(review?.label).toBe("Alter");
    expect(review?.hunks).toHaveLength(1);
    expect(marked()).toEqual(["고친 문단"]);
  });

  test("표시는 저장 문자열에 들어가지 않는다", () => {
    editor = open(BEFORE);
    const next = "# 안내\n\n첫 문단\n\n고친 문단\n\n끝 문단";
    alterRewrites(editor, next);
    expect(serializeEditorMarkdown(editor)).toBe(next);
  });

  test("알리지 않은 바깥 변경은 검토하지 않는다", () => {
    editor = open(BEFORE);
    injectFromOutside(editor, "# 안내\n\n임시 저장에서 되살린 글");
    expect(getExternalEditReview(editor)).toBeNull();
    expect(marked()).toEqual([]);
  });

  test("알림은 한 번만 쓰인다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, "# 안내\n\n고친 글");
    injectFromOutside(editor, "# 안내\n\n다른 데서 온 글");
    expect(getExternalEditReview(editor)).toBeNull();
  });

  test("오래된 알림은 쓰이지 않는다", () => {
    jest.useFakeTimers();
    try {
      editor = open(BEFORE);
      announceExternalEdit("Alter");
      jest.advanceTimersByTime(5000);
      injectFromOutside(editor, "# 안내\n\n한참 뒤에 온 글");
      expect(getExternalEditReview(editor)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test("내용이 같으면 검토하지 않는다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, BEFORE);
    expect(getExternalEditReview(editor)).toBeNull();
  });

  test("되돌리면 바뀌기 전 문서가 그대로 돌아오고 표시가 사라진다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, "# 새 제목\n\n완전히 다른 글");

    expect(editor.commands.revertExternalEdit()).toBe(true);
    expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
    expect(getExternalEditReview(editor)).toBeNull();
    expect(marked()).toEqual([]);
  });

  // 본문과 함께 바꾼 제목은 편집기 밖에 있다. 모두 되돌렸을 때만 돌려놓을 수 있게 알린다.
  test("모두 되돌리면 한 번 알리고, 확인하면 알리지 않는다", () => {
    const onReverted = jest.fn();
    const rewrite = () => {
      announceExternalEdit("Alter", onReverted);
      injectFromOutside(editor, "# 새 안내\n\n첫 문단\n\n둘째 문단\n\n새 끝");
    };
    editor = open(BEFORE);
    rewrite();
    editor.commands.revertExternalEditAt(0);
    expect(onReverted).not.toHaveBeenCalled();
    editor.commands.revertExternalEditAt(0);
    expect(onReverted).toHaveBeenCalledTimes(1);

    rewrite();
    editor.commands.revertExternalEdit();
    expect(onReverted).toHaveBeenCalledTimes(2);

    rewrite();
    editor.commands.acceptExternalEdit();
    expect(onReverted).toHaveBeenCalledTimes(2);
  });

  test("표·수식·정렬이 있는 문서도 되돌리면 저장 문자열이 같다", () => {
    const rich =
      "| 때 | 일 |\n| --- | --- |\n| 12시 | **점심** |\n\n값은 $x^2$ 입니다\n\n- [ ] 할 일\n- [x] 한 일";
    editor = open(rich);
    const saved = serializeEditorMarkdown(editor);
    alterRewrites(editor, "다 지우고 새로 씀");
    editor.commands.revertExternalEdit();
    expect(serializeEditorMarkdown(editor)).toBe(saved);
  });

  // #2485: 코드 블록으로 끝나는 글은 편집기가 끝에 빈 문단을 스스로 붙여, 고친 곳보다 한 곳 더(빈 「지워짐」) 세고
  // 되돌리면 끝에 빈 문단이 둘 붙었다.
  test("편집기가 글 끝에 붙이는 빈 문단은 바뀐 곳으로 세지 않고, 되돌려도 늘지 않는다", () => {
    const code = "# 안내\n\n첫 문단\n\n```js\nconst a = 1;\n```";
    editor = open(code);
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: "paragraph" }); // 편집기가 붙이는 끝 빈 문단
    const saved = serializeEditorMarkdown(editor);
    alterRewrites(editor, "# 안내\n\n고친 문단\n\n```js\nconst a = 1;\n```");
    expect(getExternalEditReview(editor)?.hunks).toHaveLength(1);
    expect(marked()).toEqual(["고친 문단"]);
    editor.commands.revertExternalEdit();
    expect(serializeEditorMarkdown(editor)).toBe(saved);
    expect(editor.getHTML().match(/<p><\/p>/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  test("되돌린 것은 실행 취소로 다시 무를 수 있다", () => {
    editor = open(BEFORE);
    const next = "# 안내\n\n고친 글";
    alterRewrites(editor, next);
    editor.commands.revertExternalEdit();
    editor.commands.undo();
    expect(serializeEditorMarkdown(editor)).toBe(next);
  });

  test("확인하면 내용은 그대로 두고 표시만 지운다", () => {
    editor = open(BEFORE);
    const next = "# 안내\n\n고친 글";
    alterRewrites(editor, next);

    expect(editor.commands.acceptExternalEdit()).toBe(true);
    expect(serializeEditorMarkdown(editor)).toBe(next);
    expect(getExternalEditReview(editor)).toBeNull();
  });

  test("사용자가 고치기 시작하면 받아들인 것으로 본다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, "# 안내\n\n고친 글");
    editor.commands.insertContentAt(editor.state.doc.content.size, "덧붙임");
    expect(getExternalEditReview(editor)).toBeNull();
    expect(editor.commands.revertExternalEdit()).toBe(false);
  });

  test("프로그램이 이어서 바꾼 것은 표시를 지우지 않는다", () => {
    editor = open(BEFORE);
    alterRewrites(editor, "# 안내\n\n고친 글\n\n끝 문단");
    editor
      .chain()
      .command(({ tr }) => {
        tr.setMeta("addToHistory", false).insertText("머리 ", 1);
        return true;
      })
      .run();
    expect(getExternalEditReview(editor)?.hunks).toHaveLength(1);
    expect(marked()).toEqual(["고친 글"]);
  });

  describe("한 곳만 되돌리기", () => {
    const TWO = "# 새 안내\n\n첫 문단\n\n둘째 문단\n\n새 끝";

    test("고른 곳만 돌아오고 나머지 표시는 남는다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);

      expect(editor.commands.revertExternalEditAt(0)).toBe(true);
      expect(serializeEditorMarkdown(editor)).toBe(
        "# 안내\n\n첫 문단\n\n둘째 문단\n\n새 끝"
      );
      expect(getExternalEditReview(editor)?.hunks).toHaveLength(1);
      expect(marked()).toEqual(["새 끝"]);
    });

    test("하나씩 다 되돌리면 처음 글과 같고 검토가 끝난다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);
      editor.commands.revertExternalEditAt(1);
      editor.commands.revertExternalEditAt(0);
      expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
      expect(getExternalEditReview(editor)).toBeNull();
    });

    test("한 곳을 되돌린 뒤 「되돌리기」는 남은 곳을 되돌린다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);
      editor.commands.revertExternalEditAt(0);
      editor.commands.revertExternalEdit();
      expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
    });

    test("지워진 블록을 되살린다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, "# 안내\n\n첫 문단\n\n끝 문단");
      expect(marked()).toEqual([]);
      editor.commands.revertExternalEditAt(0);
      expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
    });

    test("새로 들어온 블록을 걷어 낸다", () => {
      editor = open(BEFORE);
      alterRewrites(
        editor,
        "# 안내\n\n첫 문단\n\n끼어든 글\n\n둘째 문단\n\n끝 문단"
      );
      editor.commands.revertExternalEditAt(0);
      expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
    });

    test("바뀐 곳마다 단추가 뜨고, 누르면 그곳만 돌아온다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);
      const buttons = editor.view.dom.querySelectorAll<HTMLButtonElement>(
        `.${REVIEW_REVERT_CLASS}`
      );
      expect(buttons).toHaveLength(2);
      buttons[1].click();
      expect(serializeEditorMarkdown(editor)).toBe(
        "# 새 안내\n\n첫 문단\n\n둘째 문단\n\n끝 문단"
      );
      expect(
        editor.view.dom.querySelectorAll(`.${REVIEW_REVERT_CLASS}`)
      ).toHaveLength(1);
    });

    test("단추는 저장 문자열에 들어가지 않는다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);
      expect(serializeEditorMarkdown(editor)).toBe(TWO);
    });

    test("없는 번호는 실패한다", () => {
      editor = open(BEFORE);
      alterRewrites(editor, TWO);
      expect(editor.commands.revertExternalEditAt(5)).toBe(false);
    });
  });

  test("검토할 것이 없으면 명령이 실패한다", () => {
    editor = open(BEFORE);
    expect(editor.commands.revertExternalEdit()).toBe(false);
    expect(editor.commands.acceptExternalEdit()).toBe(false);
  });
});

describe("ReviewBar", () => {
  let editor: Editor;
  let root: Root;
  let container: HTMLDivElement;

  const render = (ui: ReactElement) => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(ui));
  };

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    editor?.destroy();
  });

  const button = (name: string) =>
    Array.from(container.querySelectorAll("button")).find(
      (el) => el.textContent === name
    ) as HTMLButtonElement;

  test("검토할 것이 없으면 아무것도 그리지 않는다", () => {
    editor = open(BEFORE);
    render(<ReviewBar editor={editor} />);
    expect(container.textContent).toBe("");
  });

  test("바뀐 곳 수를 보이고 「되돌리기」로 되돌린다", () => {
    editor = open(BEFORE);
    render(<ReviewBar editor={editor} />);
    act(() =>
      alterRewrites(editor, "# 안내\n\n첫 문단\n\n고친 문단\n\n끝 문단")
    );
    expect(container.textContent).toContain("Alter 수정 1곳");

    act(() => button("되돌리기").click());
    expect(serializeEditorMarkdown(editor)).toBe(BEFORE);
    expect(container.textContent).toBe("");
  });

  test("「확인」을 누르면 줄이 사라지고 내용은 남는다", () => {
    editor = open(BEFORE);
    render(<ReviewBar editor={editor} />);
    const next = "# 안내\n\n고친 글";
    act(() => alterRewrites(editor, next));

    act(() => button("확인").click());
    expect(container.textContent).toBe("");
    expect(serializeEditorMarkdown(editor)).toBe(next);
  });
});
