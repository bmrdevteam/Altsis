/** 문서의 표: 반복 줄 아래의 줄, 칸 글의 서식, 여러 줄 입력, 시간표 요일 */
import { fireEvent, render, screen } from "@testing-library/react";
import EditorParser from "editor/EditorParser";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: {} }) }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("./ParsedChartBlock", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ __esModule: true, default: () => null }));

const text = (value: string, more: object = {}) => ({ type: "paragraph", data: { text: value }, ...more });
const linked = (key: string, more: object = {}) => ({ type: "data", dataText: [{ tag: "DATA", location: `s//evaluation//${key}` }], ...more });
const show = (table: object[][], props: object = {}, data: object = {}) => {
  const all: any = {
    type: "archive",
    auth: "view",
    data: { data: [{ type: "table", data: { columns: table[0].map(() => 1), table, ...data } }] },
    ...props,
  };
  return render(<EditorParser {...all} />);
};
const lines = () => screen.getAllByRole("row").map((row) => Array.from(row.children).map((cell) => cell.textContent));
const repeat = { dataRepeat: { by: "s//evaluation", index: 1 } };
const db = { s: { evaluation: ["국어", "수학", "영어"].map((교과, i) => ({ 교과, 단위수: i + 1 })) } };

test("자료가 셋 이상이어도 반복 줄 아래의 합계 줄이 나온다", () => {
  show([[text("교과"), text("단위수")], [linked("교과"), linked("단위수")], [text("합계"), text("끝")]], { dbData: db }, repeat);
  expect(lines()).toEqual([["교과", "단위수"], ["국어", "1"], ["수학", "2"], ["영어", "3"], ["합계", "끝"]]);
});

test("반복 줄의 가로로 합친 칸이 줄마다 가려진 칸을 덮는다", () => {
  show([[text("교과", { colSpan: 2 }), text("")], [linked("교과", { colSpan: 2 }), text("가려짐")]], { dbData: db }, repeat);
  expect(lines()).toEqual([["교과"], ["국어"], ["수학"], ["영어"]]);
});

test("칸 글의 줄바꿈과 굵은 글씨가 서식으로 나오고, 위험한 것은 빠진다", () => {
  const { container } = show([[text("학년<br>반"), text("<strong>교과</strong> &amp; 과목"), text("<b>글</b><img src=x onerror=alert(1)>")]]);
  expect(container.textContent).toBe("학년반교과 & 과목글");
  expect(container.querySelectorAll("td br")).toHaveLength(1);
  expect(container.querySelector("strong")).toHaveTextContent("교과");
  expect(container.innerHTML).not.toContain("onerror");
});

test("입력 칸에서 나눈 줄이 저장된다", () => {
  const saved: any = {};
  show([[{ id: "c1", type: "input" }]], { auth: "edit", defaultValues: {}, onChange: (next: any) => Object.assign(saved, next) });
  const box = document.querySelector("[contenteditable]") as HTMLElement;
  box.innerHTML = "첫 줄<div>둘째 줄</div>";
  fireEvent.input(box);
  expect(saved.c1).toBe("첫 줄\n둘째 줄");
});

test("썼다가 다 지운 입력 칸은 빈 칸으로 돌아온다", () => {
  show([[{ id: "c1", type: "input", required: true }]], { auth: "edit", defaultValues: {}, onChange: () => {} });
  const box = document.querySelector("[contenteditable]") as HTMLElement;
  box.innerHTML = "<br>"; // 글을 다 지우면 브라우저가 남기는 것
  fireEvent.input(box);
  expect(box).toBeEmptyDOMElement();
});

test("시간표에서 고른 시간에는 요일이 서식 없이 담긴다", () => {
  const saved: any = {};
  show([[text(""), text("<strong>월</strong>")], [{ type: "timeRange", timeRangeStart: "09:00", timeRangeEnd: "09:50" }, { id: "c1", type: "checkbox" }]], {
    type: "timetable",
    auth: "edit",
    defaultValues: {},
    onChange: (next: any) => Object.assign(saved, next),
  });
  fireEvent.click(screen.getByRole("checkbox"));
  expect(saved.c1).toEqual({ label: "c1", day: "월", start: "09:00", end: "09:50" });
});

test("표 전체 배경 그림은 칸마다 보이고, 따로 지운 칸은 빈다", () => {
  const { container } = show([[text("가"), text("나", { backgroundImage: "" })]], {}, { cellsImage: "https://example.com/a.png" });
  const [first, second] = Array.from(container.querySelectorAll("td"));
  expect(first.style.backgroundImage).toContain("a.png");
  expect(second.style.backgroundImage).toBe("");
});
