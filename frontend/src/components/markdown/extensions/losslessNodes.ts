/**
 * 왕복 계약을 지키는 직렬화 덮어쓰기(글자·코드 블록·글머리 목록).
 *
 * tiptap-markdown 기본 직렬화가 잃는 경우만 고친다. 불러오기(parse)는 줄 첫머리 날짜(dateLineMarkers)만 빼고 기본 동작을 그대로 쓴다.
 * 무엇을 왜 지키는지는 structuralRoundTrip.test.ts의 견본이 증명한다.
 */
import { setupDateLines } from "../dateLineMarkers";
import type { Node as PMNode } from "@tiptap/pm/model";
import Text from "@tiptap/extension-text";
import CodeBlock from "@tiptap/extension-code-block";
import BulletList from "@tiptap/extension-bullet-list";
import { codeFence, escapeMarkdownText } from "../markdownTextEscape";

type MdState = {
  inTable?: boolean;
  text: (text: string, escape?: boolean) => void;
  write: (text?: string) => void;
  ensureNewLine: () => void;
  closeBlock: (node: PMNode) => void;
  renderList: (
    node: PMNode,
    indent: string,
    firstDelim: (index: number) => string
  ) => void;
};

const escapeAngleBrackets = (value: string) =>
  value.replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const LosslessText = Text.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: PMNode, parent: PMNode, index: number) {
          const previous = index > 0 ? parent.child(index - 1) : null;
          const escaped = escapeMarkdownText(node.text || "", {
            blockStart: index === 0,
            afterHardBreak: previous?.type.name === "hardBreak",
            inPipeTable: state.inTable === true,
          });
          state.text(escapeAngleBrackets(escaped));
        },
        // 줄 첫머리 날짜(「2027. 6. 18.」)를 번호 목록으로 읽지 않는다(#2935).
        parse: { setup: setupDateLines },
      },
    };
  },
});

export const LosslessCodeBlock = CodeBlock.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: PMNode) {
          const fence = codeFence(node.textContent);
          state.write(`${fence}${node.attrs.language || ""}\n`);
          state.text(node.textContent, false);
          state.ensureNewLine();
          state.write(fence);
          state.closeBlock(node);
        },
      },
    };
  },
});

const BULLET_LIKE = new Set(["bulletList", "taskList"]);

/**
 * 글머리 목록·체크리스트가 바로 이어지면 마크다운은 한 목록으로 읽는다.
 * 앞 목록과 다른 기호를 쓰면 CommonMark 규칙에 따라 새 목록이 된다.
 */
export const serializeBulletLikeList = (
  state: MdState,
  node: PMNode,
  parent: PMNode,
  index: number
): void => {
  let run = 0;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (!BULLET_LIKE.has(parent.child(i).type.name)) break;
    run += 1;
  }
  const marker = run % 2 === 1 ? "*" : "-";
  state.renderList(node, "  ", () => `${marker} `);
};

export const LosslessBulletList = BulletList.extend({
  addStorage() {
    return { markdown: { serialize: serializeBulletLikeList } };
  },
});
