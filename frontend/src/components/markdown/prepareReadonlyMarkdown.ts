import { preprocessCallouts } from "./extensions/callout";
import { repairCanvasMarkdown } from "./canvas/canvasModel";
import {
  preserveMarkdownCode,
  restoreMarkdownCode,
} from "./preserveMarkdownCode";

const MENTION_RE = /@\[([^\]\n]+)\]\(([^)\s]+)\)/g;

const escapeAttr = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * 읽기 전용 TipTap 보기에 넘기기 전 본문 정리.
 * 코드 블록·인라인 코드는 건드리지 않고, 콜아웃 `> [!NOTE]`는 콜아웃 상자로,
 * 멘션 `@[이름](id)`는 칩으로 읽히게 HTML로 바꾼다. 저장된 글은 바꾸지 않는다.
 */
export const prepareReadonlyMarkdown = (content: string): string => {
  const repaired = repairCanvasMarkdown(content || "");
  const { withPlaceholders, preserved } = preserveMarkdownCode(repaired);
  const next = preprocessCallouts(withPlaceholders, preserved).replace(
    MENTION_RE,
    (_m, name: string, id: string) =>
      `<span data-type="mention" data-id="${escapeAttr(id)}" data-label="${escapeAttr(
        name
      )}">@${escapeAttr(name)}</span>`
  );
  return restoreMarkdownCode(next, preserved);
};
