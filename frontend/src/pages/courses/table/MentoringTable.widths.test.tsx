import { fireEvent, render, screen } from "@testing-library/react";
import MentoringTable, { TTableHeader } from "./MentoringTable";

const header: TTableHeader[] = [
  { text: "이름", key: "studentName", type: "text", width: "80px", sticky: true },
  { text: "점수", key: "evaluation.점수", type: "input-number" },
  { text: "활동 자료", key: "evaluation.활동 자료", type: "custom", render: (row) => <b>{row._id} 파일</b> },
];
const data = [{ _id: "e1", studentName: "김하늘", evaluation: {} }];
const KEY = "test.widths";

const draw = (onChange = jest.fn()) =>
  render(<MentoringTable type="object-array" data={data} header={header} widthsKey={KEY} onChange={onChange} />);
const cols = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("col")).map((col) => (col as HTMLElement).style.width);

beforeEach(() => localStorage.clear());

test("화살표 키로 바꾼 너비가 기기에 남고, 두 번 누르면 처음으로 돌아간다", () => {
  const { container, unmount } = draw();
  expect(cols(container)).toEqual(["80px", "96px", "200px"]);
  fireEvent.keyDown(screen.getAllByRole("separator")[1], { key: "ArrowRight" });
  expect(cols(container)[1]).toBe("112px");
  unmount();

  const again = draw().container;
  expect(cols(again)[1]).toBe("112px");
  fireEvent.doubleClick(screen.getAllByRole("separator")[1]);
  expect(cols(again)[1]).toBe("96px");
});

test("안 쓴 점수는 빈칸이고, 다른 칸은 그대로 그린다", () => {
  const onChange = jest.fn();
  const { container } = draw(onChange);
  const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "85" } });
  expect(input.value).toBe("85");
  fireEvent.change(input, { target: { value: "" } });
  expect(input.value).toBe("");
  expect(screen.getByText("e1 파일")).toBeTruthy();
});

test("점수로 줄을 세워도 점수를 안 쓴 학생이 표에서 사라지지 않는다", () => {
  const rows = [
    { _id: "e1", studentName: "김하늘", evaluation: {} },
    { _id: "e2", studentName: "이바다", evaluation: { 점수: 0 } },
    { _id: "e3", studentName: "박노을", evaluation: { 점수: 9 } },
  ];
  render(<MentoringTable type="object-array" data={rows} header={header} />);
  fireEvent.click(screen.getByRole("button", { name: "점수" }));
  expect(screen.getAllByText(/김하늘|이바다|박노을/).map((one) => one.textContent)).toEqual(["이바다", "박노을", "김하늘"]);
});

test("줄을 고르는 칸은 누구를 고르는지 읽히고 눌린 상태가 바뀐다", () => {
  const onChange = jest.fn();
  render(<MentoringTable type="object-array" data={data} header={[{ text: "checkbox", key: "checkbox", type: "checkbox" }, ...header]} onChange={onChange} />);
  const box = screen.getByRole("checkbox", { name: "김하늘" });
  expect(box).toHaveAttribute("aria-checked", "false");
  fireEvent.click(box);
  expect(screen.getByRole("checkbox", { name: "김하늘" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("checkbox", { name: "전체 선택" }));
  expect(screen.getByRole("checkbox", { name: "김하늘" })).toHaveAttribute("aria-checked", "false");
});
