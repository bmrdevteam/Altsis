/** 답하는 칸: 학생 고르기와 표로 쓰기 */
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { TAltFormField } from "types/altForm";
import StudentAnswer from "./StudentAnswer";
import TableAnswer from "./TableAnswer";

const mockStudents = jest.fn();
let mockParent = false;
let mockRole = "teacher";
jest.mock("hooks/useActivityLinkAPI", () => () => ({ RActivityStudents: mockStudents }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me", isParent: mockParent }, currentRegistration: { role: mockRole } }) }));

const student = (userName: string, group = "1") => ({ user: userName, userId: userName, userName, grade: "2", group });
const settle = (ms = 0) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const names = () => screen.queryAllByRole("option").map((one) => one.textContent);

describe("학생 고르기", () => {
  const onChange = jest.fn();
  const start = async () => {
    render(<StudentAnswer formId="f" label="학생" disabled={false} onChange={onChange} />);
    fireEvent.focus(screen.getByRole("combobox"));
    await settle();
  };
  const type = async (text: string) => {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: text } });
    await settle(300);
  };
  beforeEach(() => {
    jest.clearAllMocks();
    mockParent = false;
    mockRole = "teacher";
    mockStudents.mockImplementation(async ({ query }) => ({ mine: query.q ? [] : [student("이도윤"), student("박지호")], students: query.q ? [student("최서아", "3")] : [] }));
  });

  test("칸을 누르면 우리 반이 먼저 보이고, 쓰면 그 안에서 줄인다. Enter로 고르면 학년과 반이 함께 남는다", async () => {
    await start();
    expect(names()).toEqual(["이이도윤2학년 1반", "박박지호2학년 1반"]);
    await type("도윤");
    expect(names()).toHaveLength(1);
    expect(mockStudents).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(student("이도윤"));
  });

  test("우리 반에 없는 이름을 쓰면 전체 학생에서 찾는다", async () => {
    await start();
    await type("서아");
    expect(mockStudents).toHaveBeenLastCalledWith({ query: { form: "f", q: "서아" } });
    expect(screen.getByRole("button", { name: "전체 학생" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("option"));
    expect(onChange).toHaveBeenCalledWith(student("최서아", "3"));
  });

  test("학부모에게는 자녀가 바로 보이고 범위 단추가 없다", async () => {
    mockParent = true;
    await start();
    expect(names()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "전체 학생" })).toBeNull();
  });
});

describe("누구의 서류인가", () => {
  const onChange = jest.fn();
  const open = async (mine: unknown[]) => {
    mockStudents.mockResolvedValue({ mine, students: [] });
    render(<StudentAnswer formId="f" label="학생" disabled={false} onChange={onChange} />);
    await settle();
  };
  beforeEach(() => {
    jest.clearAllMocks();
    mockParent = false;
    mockRole = "teacher";
  });

  test("자녀가 한 명인 학부모는 고르지 않아도 들어간다. 둘이면 고른다", async () => {
    mockParent = true;
    await open([student("이도윤")]);
    expect(onChange).toHaveBeenCalledWith(student("이도윤"));
    onChange.mockClear();
    await open([student("이도윤"), student("이서아")]);
    expect(onChange).not.toHaveBeenCalled();
  });

  test("학생과 교사에게는 저절로 넣지 않는다(친구를 고르는 활동일 수 있다). 학생에게는 범위 단추가 없다", async () => {
    mockRole = "student";
    await open([student("이도윤")]);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.focus(screen.getByRole("combobox"));
    await settle();
    expect(names()).toEqual(["이이도윤2학년 1반"]);
    expect(screen.queryByRole("button", { name: "전체 학생" })).toBeNull();
  });
});

describe("표로 쓰기", () => {
  const field = { _id: "t", label: "물품", type: "docResponse", validation: { table: { product: { left: "수량", right: "단가", target: "금액" } } } } as unknown as TAltFormField;
  const TABLE = "| 품목 | 수량 | 단가 | 금액 |\n| --- | --- | --- | --- |\n|   |   |   |   |\n|   |   |   |   |";
  let saved = "";
  const Host = () => {
    const [value, setValue] = useState(TABLE);
    saved = value;
    return <TableAnswer field={field} value={value} onChange={setValue} />;
  };
  const cell = (row: number, column: string) => screen.getByRole("textbox", { name: `${row}번째 줄 ${column}` });
  const write = (row: number, column: string, text: string) => fireEvent.change(cell(row, column), { target: { value: text } });

  test("수량과 단가를 쓰면 금액이 채워진다. 금액은 쓰는 칸이 아니고, 나오면 쉼표가 찍힌다", () => {
    render(<Host />);
    write(1, "수량", "10");
    write(1, "단가", "4200");
    expect(saved.split("\n")[2]).toBe("|   | 10 | 4200 | 42,000 |");
    fireEvent.blur(cell(1, "단가"));
    expect(saved.split("\n")[2]).toBe("|   | 10 | 4,200 | 42,000 |");
    expect(screen.queryByRole("textbox", { name: "1번째 줄 금액" })).toBeNull();
  });

  test("쓰는 중인 끝 빈칸과 세로줄 글자를 지킨다", () => {
    render(<Host />);
    write(1, "품목", "가 ");
    expect(cell(1, "품목")).toHaveValue("가 ");
    write(1, "품목", "가|나");
    expect(cell(1, "품목")).toHaveValue("가|나");
    expect(saved.split("\n")[2]).toContain("가\\|나");
  });

  test("엑셀에서 복사한 칸을 붙이면 줄을 늘려 나눠 넣는다", () => {
    render(<Host />);
    fireEvent.paste(cell(2, "품목"), { clipboardData: { getData: () => "장갑\t4\t9,000\r\n종이\t2\t3,000\r\n" } });
    expect(saved.split("\n").slice(3)).toEqual(["| 장갑 | 4 | 9,000 | 36,000 |", "| 종이 | 2 | 3,000 | 6,000 |"]);
  });

  test("줄을 더하고 지운다. 마지막 줄은 지울 수 없다", () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "+ 줄 추가" }));
    expect(saved.split("\n")).toHaveLength(5);
    const remove = () => fireEvent.click(screen.getByRole("button", { name: "1번째 줄 지우기" }));
    remove();
    remove();
    expect(screen.getByRole("button", { name: "1번째 줄 지우기" })).toBeDisabled();
  });
});
