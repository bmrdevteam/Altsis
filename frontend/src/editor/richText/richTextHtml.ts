/**
 * 양식 에디터의 글 칸(문단 블록, 표 칸)이 저장하는 HTML을 다루는 순수 함수.
 *
 * 저장 형식은 바꾸지 않는다. 글 칸 하나의 값은 전처럼 HTML 문자열이고, 줄은 `<br>`로 나눈다.
 * 새 입력기(RichTextField)가 다루는 서식만 든 값인지 먼저 가려서, 그 밖의 것이 든 값
 * (예전에 붙여넣은 그림·표·목록 등)은 예전 입력 방식으로 열어 내용을 잃지 않게 한다.
 */

/** 새 입력기가 그대로 담을 수 있는 요소 */
const INLINE_TAGS = new Set(["B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL", "BR", "SPAN"]);
const LINE_TAGS = new Set(["DIV", "P"]);

/** span의 style에서 담을 수 있는 속성 */
const SPAN_STYLE_PROPS = new Set(["color", "font-size", "font-family"]);

const parse = (html: string): HTMLElement =>
  new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;

const styleProps = (el: Element): string[] =>
  (el.getAttribute("style") || "")
    .split(";")
    .map((part) => part.split(":")[0].trim().toLowerCase())
    .filter(Boolean);

const isSupportedElement = (el: Element, topLevel: boolean): boolean => {
  const attributes = Array.from(el.attributes).map((attr) => attr.name.toLowerCase());
  if (LINE_TAGS.has(el.tagName)) {
    // 줄 요소는 맨 바깥에만, 꾸밈 없이 있을 때만 줄로 본다(정렬을 준 줄은 담지 못한다).
    return topLevel && attributes.length === 0;
  }
  if (!INLINE_TAGS.has(el.tagName)) return false;
  if (el.tagName !== "SPAN") return attributes.length === 0;
  return (
    attributes.every((name) => name === "style") &&
    styleProps(el).every((prop) => SPAN_STYLE_PROPS.has(prop))
  );
};

const allSupported = (parent: Element, topLevel: boolean): boolean =>
  Array.from(parent.children).every(
    (child) => isSupportedElement(child, topLevel) && allSupported(child, false)
  );

/** 새 입력기로 열어도 내용과 모양을 잃지 않는 값인가. 빈 값은 그렇다. */
export const isSupportedRichHtml = (html: string | null | undefined): boolean => {
  if (!html) return true;
  return allSupported(parse(html), true);
};

/**
 * 입력기에 넣기 전 모양 맞추기. 브라우저 입력이 빈 줄을 `<div><br></div>`로 남기는데,
 * 그대로 읽으면 줄바꿈이 하나 더 생긴다.
 */
export const prepareRichHtml = (html: string | null | undefined): string => {
  if (!html) return "";
  const body = parse(html);
  body.querySelectorAll("div, p").forEach((line) => {
    const only = line.childNodes.length === 1 ? line.firstChild : null;
    if (only && only.nodeName === "BR") line.innerHTML = "";
  });
  return body.innerHTML;
};

/** 줄(문단)마다의 HTML을 저장 값으로 합친다. 줄은 `<br>`로 나눈다. */
export const joinRichLines = (lines: string[]): string => lines.join("<br>");

/** 견줄 때 쓰는, 값이 보여 주는 글 줄 목록. 시험과 「바뀐 게 있는가」 판단에 쓴다. */
export const richTextLines = (html: string | null | undefined): string[] => {
  if (!html) return [""];
  const body = parse(prepareRichHtml(html));
  const lines: string[] = [""];
  const push = () => lines.push("");
  const walk = (node: Node, topLevel: boolean) => {
    node.childNodes.forEach((child, index) => {
      if (child.nodeType === Node.TEXT_NODE) {
        lines[lines.length - 1] += child.textContent || "";
        return;
      }
      const el = child as Element;
      if (el.tagName === "BR") {
        push();
        return;
      }
      if (topLevel && LINE_TAGS.has(el.tagName)) {
        // 줄 요소는 앞에 글이 있었으면 새 줄에서 시작한다.
        if (index > 0) push();
        walk(el, false);
        return;
      }
      walk(el, false);
    });
  };
  walk(body, true);
  return lines;
};

/**
 * 붙여넣은 표(엑셀, 구글 시트)를 줄글로. 글 칸은 표를 담지 못해, 그대로 두면 여러 칸의 글이 띄어쓰기 없이 붙는다.
 * 표의 한 줄은 한 줄로, 칸 사이는 빈칸으로 둔다.
 */
export const pastedTablesToLines = (html: string): string => {
  if (!/<table/i.test(html)) return html;
  const body = parse(html);
  // 표 안의 표부터 푼다
  Array.from(body.querySelectorAll("table")).reverse().forEach((table) => {
    const lines = Array.from(table.rows).map((row) => {
      const line = document.createElement("p");
      Array.from(row.cells).forEach((cell, i) => {
        if (i > 0) line.append(" ");
        const inner = Array.from(cell.querySelectorAll("p, div, li, br"));
        inner.forEach((el) => el.after(" ")); // 칸 안의 줄도 빈칸으로 잇는다
        line.append(...(inner.length ? [(cell.textContent ?? "").replace(/\s+/g, " ").trim()] : Array.from(cell.childNodes)));
      });
      return line;
    });
    table.replaceWith(...lines);
  });
  return body.innerHTML;
};

/** 붙여넣은 글자의 줄. 가운데 빈 줄은 남기고, 복사할 때 따라온 맨 끝 줄바꿈만 뺀다. */
export const pastedTextLines = (text: string): string[] =>
  text.replace(/(\r\n?|\n)+$/, "").split(/\r\n?|\n/);
