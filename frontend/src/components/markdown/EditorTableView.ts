import type { Node as PMNode } from "@tiptap/pm/model";
import { TableView } from "@tiptap/extension-table";

/** 첫 줄 칸들의 너비. 표의 열 너비는 여기서 정해진다 */
const columnWidths = (table: PMNode): string => {
  const widths: unknown[] = [];
  table.firstChild?.forEach(({ attrs }) => widths.push([attrs.colspan, attrs.colwidth]));
  return JSON.stringify(widths);
};

/**
 * 표를 그리는 뷰. 라이브러리의 뷰는 너비가 있던 열이 너비 없는 열로 바뀌면 옛 너비를 지우지 않는다: 열을 끌어 넓힌 뒤 실행 취소해도
 * 넓은 채였고, 문서에 새 스타일을 입히면 앞 표의 너비가 남아 칸 비율이 틀어졌다. 열 너비가 달라졌으면 열을 새로 그리게 한다.
 */
export class EditorTableView extends TableView {
  update(node: PMNode): boolean {
    if (node.type === this.node.type && columnWidths(node) !== columnWidths(this.node)) this.colgroup.replaceChildren();
    return super.update(node);
  }
}
