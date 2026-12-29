import { caretEdges, editableRootOf } from "./caretEdges";

const field = (html: string): HTMLElement => {
  const root = document.createElement("div");
  root.setAttribute("contenteditable", "true");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
};

/** 글 칸 전체 글자 기준 offset 자리에 커서를 둔다. */
const caretAt = (root: HTMLElement, node: Node, offset: number) => {
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  selection.addRange(range);
  return caretEdges(root, selection);
};

const textNodes = (root: HTMLElement): Text[] => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  while (walker.nextNode()) out.push(walker.currentNode as Text);
  return out;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("caretEdges", () => {
  test("한 줄 글의 앞·가운데·끝", () => {
    const root = field("<p>가나다</p>");
    const [t] = textNodes(root);
    expect(caretAt(root, t, 0)).toMatchObject({ atStart: true, atEnd: false });
    expect(caretAt(root, t, 1)).toMatchObject({ atStart: false, atEnd: false });
    expect(caretAt(root, t, 3)).toMatchObject({ atStart: false, atEnd: true });
  });

  test("서식이 바뀌는 자리는 글의 끝이 아니다", () => {
    // 「앞뒤」에서 「뒤」만 굵게: 「앞」 조각의 끝이지만 글 가운데다.
    const root = field("<p>앞<strong>뒤</strong></p>");
    const [front, back] = textNodes(root);
    expect(caretAt(root, front, 1)).toMatchObject({
      atStart: false,
      atEnd: false,
    });
    expect(caretAt(root, back, 0)).toMatchObject({
      atStart: false,
      atEnd: false,
    });
    expect(caretAt(root, back, 1)).toMatchObject({ atEnd: true });
  });

  test("여러 줄 칸에서는 첫 줄·마지막 줄에서만 위아래 가장자리다", () => {
    const root = field("<p>첫 줄</p><p>가운데</p><p>끝 줄</p>");
    const [first, middle, last] = textNodes(root);
    expect(caretAt(root, first, 1)).toMatchObject({
      onFirstLine: true,
      onLastLine: false,
    });
    expect(caretAt(root, middle, 1)).toMatchObject({
      onFirstLine: false,
      onLastLine: false,
    });
    expect(caretAt(root, last, 1)).toMatchObject({
      onFirstLine: false,
      onLastLine: true,
    });
  });

  test("둘째 줄 맨 앞은 글 칸의 맨 앞이 아니다", () => {
    const root = field("<p>첫 줄</p><p>둘째</p>");
    const [, second] = textNodes(root);
    expect(caretAt(root, second, 0)).toMatchObject({ atStart: false });
  });

  test("첫 줄 끝은 글 칸의 끝이 아니다", () => {
    const root = field("<p>첫 줄</p><p>둘째</p>");
    const [first] = textNodes(root);
    expect(caretAt(root, first, 3)).toMatchObject({ atEnd: false });
  });

  test("줄바꿈(<br>)으로 나뉜 줄도 줄로 센다", () => {
    const root = field("<p>위<br>아래</p>");
    const [up, down] = textNodes(root);
    expect(caretAt(root, up, 1)).toMatchObject({
      onFirstLine: true,
      onLastLine: false,
      atEnd: false,
    });
    expect(caretAt(root, down, 0)).toMatchObject({
      onFirstLine: false,
      onLastLine: true,
      atStart: false,
    });
  });

  test("빈 줄을 세우는 <br>은 줄바꿈으로 세지 않는다", () => {
    const root = field('<p><br class="ProseMirror-trailingBreak"></p>');
    expect(caretAt(root, root.firstChild!, 0)).toEqual({
      atStart: true,
      atEnd: true,
      onFirstLine: true,
      onLastLine: true,
    });
  });

  test("옛 글 칸(블록 없이 글자와 <br>)에서도 같다", () => {
    const root = field("위<br>아래<br>");
    const [up, down] = textNodes(root);
    expect(caretAt(root, up, 0)).toMatchObject({
      atStart: true,
      onFirstLine: true,
      onLastLine: false,
    });
    expect(caretAt(root, down, 2)).toMatchObject({
      atEnd: true,
      onLastLine: true,
    });
  });

  test("범위를 골랐거나 커서가 밖에 있으면 null", () => {
    const root = field("<p>가나다</p>");
    const [t] = textNodes(root);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    const range = document.createRange();
    range.setStart(t, 0);
    range.setEnd(t, 2);
    selection.addRange(range);
    expect(caretEdges(root, selection)).toBeNull();

    const other = field("<p>다른 칸</p>");
    expect(caretAt(root, textNodes(other)[0], 0)).toBeNull();
  });
});

describe("editableRootOf", () => {
  test("글 칸 안의 요소면 그 글 칸을, 아니면 null을 준다", () => {
    const root = field("<p><strong>굵게</strong></p>");
    expect(editableRootOf(root.querySelector("strong"))).toBe(root);
    const select = document.createElement("select");
    document.body.appendChild(select);
    expect(editableRootOf(select)).toBeNull();
  });
});
