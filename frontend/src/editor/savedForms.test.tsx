/**
 * 이미 쓰는 양식을 지키는 시험. 예전 형식으로 저장된 양식이 전과 똑같이 그려지고, 열기만 해서는 바뀌지 않아야 한다.
 * 기대값(__snapshots__)은 2026-12 오류 고치기 전의 코드로 만든 것이다. 다르게 나오면 기대값을 새로 만들지 말고
 * 쓰는 학교의 문서가 달라져도 되는지부터 본다.
 */
import { render } from "@testing-library/react";
import EditorParser from "editor/EditorParser";
import useEditorStore from "editor/store/useEditorStore";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: {} }) }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("editor/parser/blocks/ParsedChartBlock", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ __esModule: true, default: () => null }));

const BY = "s//evaluation";
let nextId = 0;
const text = (value: string, more: object = {}) => ({ id: `c${(nextId += 1)}`, type: "paragraph", data: { text: value }, ...more });
const linked = (key: string, more: object = {}) => ({ id: `c${(nextId += 1)}`, type: "data", dataText: [{ tag: "DATA", location: `${BY}//${key}` }], ...more });
const table = (rows: object[][], more: object = {}) => ({ id: `t${(nextId += 1)}`, type: "table", data: { columns: rows[0].map(() => 1), table: rows, ...more } });
const repeat = { dataRepeat: { by: BY, index: 1 } };
const rowsOf = (n: number) => Array.from({ length: n }, (_x, i) => ({ 교과: ["국어", "수학", "영어", "과학"][i], 과목: `과목${i}`, 단위수: i + 1, 점수: 90 - i }));

const forms: Record<string, object[]> = {
  "글자로 저장한 칸": [table([[text("줄 하나\n줄 둘"), text("국어 / 영어"), text("a < b"), text("<학생>")], [text("  "), text(""), { id: "none", type: "paragraph" }, text("3 > 2")]])],
  "칸 종류": [
    table([
      [text("구분", { isHeader: true, align: "center", backgroundColor: "#eee" }), { id: "in", type: "input", placeholder: "쓰기" }, { id: "sel", type: "select", options: [{ id: "1", text: "출석", value: "att" }] }],
      [{ id: "time", type: "time" }, { id: "time2", type: "time", data: { text: "09:10" } }, { id: "range", type: "timeRange", timeRangeStart: "09:00", timeRangeEnd: "09:50" }],
      [{ id: "chk", type: "checkbox" }, { id: "old", name: "옛이름", type: "input" }, text("그림", { backgroundImage: "https://example.com/a.png", backgroundSize: "contain" })],
    ], { fontSize: "12px", borderColor: "#333", backgroundImage: "https://example.com/a.png" }),
  ],
  "합친 칸": [table([[text("가", { colSpan: 2 }), text(""), text("나", { rowSpan: 2 })], [text("다"), text("라"), text("")], [text("마", { colSpan: "2" }), text(""), text("바")]])],
  "그림과 문단": [
    { id: "p", type: "paragraph", data: { text: "<b>제목</b><br>둘째 줄", textAlign: "center" } },
    { id: "i1", type: "image", data: { src: "https://example.com/a.png", width: 50, alignment: "center" } },
    { id: "i2", type: "image", data: { src: "https://example.com/a.png", width: 30, alignment: "right", caption: "학교" } },
    { id: "d", type: "divider", data: {} },
  ],
  "반복하는 표": [table([[text("교과"), text("과목"), text("단위수")], [linked("교과"), linked("과목"), linked("단위수")]], repeat)],
  "반복 줄을 넉넉히 합친 표": [table([[text("구분"), text("과목")], [text("1학기", { rowSpan: 20 }), linked("과목")]], repeat)],
  "머리글부터 넉넉히 합친 표": [table([[text("1학기", { rowSpan: 20 }), text("과목")], [text(""), linked("과목")]], repeat)],
  "점수로 정렬한 표": [table([[text("교과"), text("점수")], [linked("교과"), linked("점수")]], { ...repeat, dataOrder: [{ by: "점수", order: "asc" }] })],
};
/** 반복 줄 아래에 줄이 있는 표. 자료가 적을 때는 전에도 바르게 나왔다. */
const below: Record<string, object[]> = {
  "합계 줄이 있는 표": [table([[text("교과"), text("단위수")], [linked("교과"), linked("단위수")], [text("합계"), text("끝")]], repeat)],
};

const values = () => ({ in: "첫 줄\n둘째 줄", sel: "att", chk: { label: "월" }, 옛이름: "예전 값" });
const show = (blocks: object[], auth: "edit" | "view", rows: number) => {
  const { container, unmount } = render(
    <EditorParser data={{ data: JSON.parse(JSON.stringify(blocks)) }} auth={auth} type="archive" defaultValues={values()} dbData={{ s: { evaluation: rowsOf(rows) } }} />,
  );
  const html = container.innerHTML;
  unmount();
  return html;
};

test.each(Object.keys(forms))("전과 똑같이 그린다: %s", (name) => {
  for (const auth of ["edit", "view"] as const) for (const rows of [1, 2, 4]) expect(show(forms[name], auth, rows)).toMatchSnapshot(`${auth} 자료 ${rows}개`);
});

test.each(Object.keys(below))("전과 똑같이 그린다: %s", (name) => {
  for (const rows of [1, 2]) expect(show(below[name], "view", rows)).toMatchSnapshot(`자료 ${rows}개`);
});

test("열기만 해서는 저장된 내용이 바뀌지 않고 「저장 안 함」도 뜨지 않는다", async () => {
  const data = JSON.parse(JSON.stringify([...Object.values(forms).flat(), ...Object.values(below).flat()]));
  await useEditorStore.getState().loadForm("f", { RForm: async () => ({ form: { title: "양식", type: "print", data: JSON.parse(JSON.stringify(data)) } }) });
  const { default: Content } = await import("editor/layout/Content");
  const { unmount } = render(<Content />);
  unmount();
  expect(JSON.stringify(useEditorStore.getState().blocks)).toBe(JSON.stringify(data));
  expect(useEditorStore.getState().getIsDirty()).toBe(false);
});
