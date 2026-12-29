import useEditorStore from "../store/useEditorStore";
import { insertIssueField } from "./insertIssueField";

const at = (field: string) => `s//issue//${field}`;
const table = (cell: object) => ({ id: "b1", type: "table", data: { columns: [1], table: [[{ id: "c", ...cell }]] } });
const open = (blocks: any[]) => useEditorStore.setState({ blocks, selectedBlockId: null, selectedCellPosition: null } as any);
const pick = () => useEditorStore.setState({ selectedBlockId: "b1", selectedCellPosition: { row: 0, col: 0 } } as any);
const cells = () => useEditorStore.getState().blocks.map((b: any) => b.data.table[0][0]);

it("고른 글 칸의 글 뒤에 이어 넣고, 서명은 띄우지 않는다", () => {
  open([table({ type: "paragraph", data: { text: "문서번호" } })]);
  pick();
  insertIssueField(at("no"));
  expect(cells()).toHaveLength(1);
  expect(cells()[0]).toMatchObject({ type: "data", dataText: ["문서번호", " ", { tag: "DATA", location: at("no") }] });
  insertIssueField(at("sign//직인"));
  expect(cells()[0].dataText).toHaveLength(4);
});

it("입력 칸을 골랐으면 그 칸을 두고 아래에 새 칸을 넣는다", () => {
  open([table({ type: "input", name: "소견" })]);
  pick();
  insertIssueField(at("date"));
  expect(cells()[0]).toMatchObject({ type: "input", name: "소견" });
  expect(cells()[1]).toMatchObject({ type: "data", borderStyle: "none", dataText: [{ tag: "DATA", location: at("date") }] });
});

it("고른 것이 없으면 문서 끝에 넣고, 이어서 누르면 같은 칸에 들어간다", () => {
  open([]);
  insertIssueField(at("date"));
  insertIssueField(at("no"));
  expect(cells()).toHaveLength(1);
  expect(cells()[0].dataText).toHaveLength(3);
});
