import useGenerateId from "hooks/useGenerateId";
import useEditorStore from "../store/useEditorStore";
import { CellData, DataTextElement } from "../types";
import { cellTextPieces } from "./cellText";
import { parseIssueLocation } from "./issueFields";

const generateId = useGenerateId;

/** 칸에 있던 글을 데이터 칸의 앞 글로 옮긴다. 데이터 칸이면 그대로. */
const piecesOf = (cell: CellData): DataTextElement[] => {
  if (cell.type === "data") return [...(cell.dataText || [])];
  return cell.data?.text ? cellTextPieces(cell.data.text) : [];
};

/**
 * 발급 정보 자리를 넣는다. 글이나 데이터 칸을 골랐으면 그 칸의 글 뒤에, 아니면 고른 블록 아래에 테두리 없는 한 칸으로.
 * 입력·선택 같은 칸은 종류를 바꾸면 그 설정이 사라지므로 건드리지 않고 아래에 새로 넣는다.
 */
export const insertIssueField = (location: string) => {
  const store = useEditorStore.getState();
  const piece: DataTextElement = { tag: "DATA", location };
  const field = parseIssueLocation(location)?.field;
  const { selectedBlockId, selectedCellPosition: at } = store;
  const cell = store.getSelectedCell();

  if (selectedBlockId && at && cell && (cell.type === "paragraph" || cell.type === "data")) {
    const pieces = piecesOf(cell);
    const last = pieces[pieces.length - 1];
    // 서명은 이름 글자에 겹쳐 찍으므로 띄우지 않는다.
    const gap = pieces.length > 0 && field !== "sign" && !(typeof last === "string" && /\s$/.test(last));
    store.updateCell(selectedBlockId, at.row, at.col, {
      type: "data",
      data: { text: "" },
      dataText: [...pieces, ...(gap ? [" "] : []), piece],
    });
    return;
  }

  const index = selectedBlockId ? store.getBlockIndex(selectedBlockId) : -1;
  store.addBlock({
    blockType: "table",
    insertAfterIndex: index >= 0 ? index + 1 : store.blocks.length,
    blockData: {
      columns: [1],
      table: [
        [
          {
            id: `${generateId(12)}-${generateId(12)}`,
            type: "data",
            data: { text: "" },
            dataText: [piece],
            align: field === "no" ? "left" : "center",
            borderStyle: "none",
          },
        ],
      ],
    } as any,
  });
  useEditorStore.getState().selectCell({ row: 0, col: 0 });
};
