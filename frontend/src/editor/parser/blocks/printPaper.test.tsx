/** 출력 양식의 종이 모양: 종이 테두리, 구분선, 단계 네모, 쪽마다 다시 찍는 머리 줄, 자료가 없는 표 */
import { render, screen } from "@testing-library/react";
import EditorParser from "editor/EditorParser";
import { dividerStyle, frameStyle } from "../../functions/paperLook";
import { headRows } from "../tableRepeat";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { schoolId: "S", formArchive: [] } }) }));
jest.mock("hooks/useDocIssueAPI", () => ({ __esModule: true, default: () => ({}) }));

const head = (text: string, extra = {}) => ({ id: text, type: "paragraph", data: { text }, isHeader: true, ...extra });
const cell = (key: string, extra = {}) => ({ id: `c-${key}`, type: "data", data: { text: "" }, dataText: [{ tag: "DATA", location: `S//evaluation//${key}` }], ...extra });
const table = (rows: any[][], repeat?: number) => ({ id: "t", type: "table", data: { columns: rows[0].map(() => 1), table: rows, ...(repeat === undefined ? {} : { dataRepeat: { by: "S//evaluation", index: repeat, max: 0 } }) } });
const show = (data: any[], evaluation: any[] = []) => render(<EditorParser auth="view" type="archive" data={{ data }} dbData={{ S: { evaluation, archive: {} } }} />);

it("종이 테두리 블록이 있으면 종이에 두르고, 그 자리에는 아무것도 그리지 않는다", () => {
  const { container } = show([{ id: "f", type: "frame", data: { color: "#8a6d1f" } }, { id: "p", type: "paragraph", data: { text: "상장" } }]);
  const paper = container.firstElementChild as HTMLElement;
  expect(paper).toHaveStyle({ borderStyle: "double", borderColor: "#8a6d1f" });
  expect(paper.children).toHaveLength(1);
  expect(frameStyle([{ type: "paragraph", data: {} }])).toBeUndefined();
  // 빈 설정은 저장하면서 사라질 수 있다
  expect(frameStyle([{ type: "frame" }])).toMatchObject({ borderStyle: "double" });
  expect(dividerStyle(undefined)).toMatchObject({ borderTopWidth: 1 });
});

it("수를 네모로도 보이고, 수가 아니면 글만 보인다", () => {
  const { container } = show([table([[head("수준")], [cell("수준", { levelMax: 4 })]], 1)], [{ 수준: "3" }, { 수준: "NA" }, { 수준: "" }]);
  const marks = Array.from(container.querySelectorAll("tbody tr")).map((row) => [row.querySelectorAll("i").length, row.querySelectorAll("i[data-on]").length, row.textContent]);
  expect(marks).toEqual([[4, 3, "3"], [0, 0, "NA"], [0, 0, ""]]);
});

it("반복 행 위가 모두 머리 칸이면 쪽마다 다시 찍을 머리 줄로 나눈다", () => {
  show([table([[head("과목")], [cell("과목")]], 1)], [{ 과목: "수학" }]);
  expect(screen.getByText("과목").closest("thead")).not.toBeNull();
  expect(screen.getByText("수학").closest("tbody")).not.toBeNull();
  const merged = [[head("학년", { rowSpan: 2 }), head("1학기", { colSpan: 2 }), {}], [{}, head("성적"), head("학점")], [cell("a"), cell("b"), cell("c")]];
  expect(headRows(merged, 2)).toBe(2);
  // 글 칸이 섞였거나, 머리 칸이 반복 행까지 내려오면 나누지 않는다
  expect(headRows([[head("가"), { type: "paragraph" }], [cell("a"), cell("b")]], 1)).toBe(0);
  expect(headRows([[head("가", { rowSpan: 2 }), head("나")], [{}, cell("b")]], 1)).toBe(0);
  expect(headRows([[head("가")]], null)).toBe(0);
});

it("머리 줄 없이 반복만 하는 표는 자료가 없으면 빈 자리도 남기지 않는다", () => {
  const { container } = show([table([[cell("과목")]], 0)], []);
  expect(container.querySelector("table")).toBeNull();
  expect(container.firstElementChild?.children).toHaveLength(0);
});
