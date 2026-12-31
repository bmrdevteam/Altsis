import { dataTagBeside, readDataPieces, readEditableText } from "./editableText";

const field = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
};
const DATA = '<data data-location="s//issue//no" contenteditable="false">문서번호</data>';

test.each([
  ["한 줄", "한 줄"],
  ["첫 줄<div>둘째 줄</div><div><br></div><div>넷째 줄</div>", "첫 줄\n둘째 줄\n\n넷째 줄"],
  ["<div>첫 줄</div><div>둘째 줄</div>", "첫 줄\n둘째 줄"],
  ["<div>첫 줄</div>둘째 줄", "첫 줄\n둘째 줄"],
  ["첫 줄<br>둘째 줄", "첫 줄\n둘째 줄"],
  ["첫 줄\n둘째 줄", "첫 줄\n둘째 줄"],
  ["<span>붙여</span><b>넣기</b>", "붙여넣기"],
  ["글<br>", "글"],
  ["<br>", ""],
  ["", ""],
])("입력 칸의 줄을 읽는다: %s", (html, text) => {
  expect(readEditableText(field(html))).toBe(text);
});

test("데이터 연결 창에서 Enter로 나눈 줄이 남는다", () => {
  expect(readDataPieces(field(`제 ${DATA}<span>&nbsp;</span>호<div>아래 ${DATA}</div>`))).toEqual([
    "제 ",
    { tag: "DATA", location: "s//issue//no" },
    " ",
    "호",
    { tag: "BR" },
    "아래 ",
    { tag: "DATA", location: "s//issue//no" },
  ]);
});

test("Backspace는 바로 앞, Delete는 바로 뒤의 데이터 표시만 찾는다", () => {
  const root = field(`앞${DATA}뒤`);
  const [before, tag, after] = Array.from(root.childNodes);
  const at = (node: Node, offset: number) => {
    const range = document.createRange();
    range.setStart(node, offset);
    return range;
  };
  expect(dataTagBeside(at(before, 1), "back")).toBeNull();
  expect(dataTagBeside(at(before, 1), "forward")).toBe(tag);
  expect(dataTagBeside(at(after, 0), "back")).toBe(tag);
  expect(dataTagBeside(at(after, 0), "forward")).toBeNull();
  expect(dataTagBeside(at(root, 2), "back")).toBe(tag);

  const picked = document.createRange();
  picked.selectNodeContents(root);
  expect(dataTagBeside(picked, "back")).toBeNull();
});
