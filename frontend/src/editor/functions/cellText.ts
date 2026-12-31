/**
 * 표의 글 칸에 저장된 값 읽기.
 *
 * 값은 두 꼴이 섞여 있다. 지금 편집기는 HTML(`학년<br>반`, `A &amp; B`)로 저장하고, 예전 편집기는 글자(`A & B`, `<A>`)로 저장했다.
 * 저장된 값은 옮겨 적지 않고, 읽을 때 둘을 가려 편집 화면과 문서가 같은 글을 보이게 한다.
 */
import { isSupportedRichHtml, richTextLines } from "../richText/richTextHtml";
import type { DataTextElement } from "../types";

/** 닫는 태그 없이 쓰는 요소 */
const VOID_TAGS = new Set(["br", "img", "hr", "col", "wbr"]);

const TAG = /<(\/?)([a-z][\w:-]*)/gi;
const ENTITY = /&(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i;

/** 태그 꼴로 적힌 것이 정말 태그인가. 짝이 없는 것(`<A>`, `a<b`)은 예전 편집기가 글자로 저장한 것이다. */
const isRealTag = (lower: string, name: string): boolean => {
  const key = name.toLowerCase();
  return VOID_TAGS.has(key) || (lower.includes(`<${key}`) && lower.includes(`</${key}`));
};

/** 값이 글자뿐인가. 이때는 있는 그대로 그리면 된다. */
export const isPlainCellText = (text: string): boolean => {
  const lower = text.toLowerCase();
  return !ENTITY.test(text) && Array.from(text.matchAll(TAG)).every(([, , name]) => !isRealTag(lower, name));
};

/** 칸의 값을 HTML로. 글자로 저장된 `<`는 글자로 둔다. */
export const cellHtml = (value: unknown): string => {
  const text = String(value ?? "");
  const lower = text.toLowerCase();
  return text.replace(TAG, (tag, _slash, name: string) => (isRealTag(lower, name) ? tag : `&lt;${tag.slice(1)}`));
};

/** 편집 화면의 글 칸에 넣을 값. 예전 값의 줄바꿈 글자를 입력기가 지우지 않게 `<br>`로 바꿔 넣는다. */
export const cellEditorHtml = (value: unknown): string => {
  const html = cellHtml(value);
  return html.includes("\n") && isSupportedRichHtml(html) ? html.replace(/\r?\n/g, "<br>") : html;
};

const linesOf = (value: unknown): string[] => {
  const text = String(value ?? "");
  return isPlainCellText(text) ? [text] : richTextLines(cellHtml(text));
};

/** 서식을 뺀 글. 줄은 빈칸으로 잇는다. */
export const cellPlainText = (value: unknown): string => linesOf(value).join(" ");

/** 글 칸의 글을 데이터 칸의 조각(글과 줄바꿈)으로. */
export const cellTextPieces = (value: unknown): DataTextElement[] =>
  linesOf(value).flatMap((line, i): DataTextElement[] => [...(i > 0 ? [{ tag: "BR" } as const] : []), ...(line ? [line] : [])]);
