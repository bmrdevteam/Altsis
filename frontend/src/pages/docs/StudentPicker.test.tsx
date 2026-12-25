import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import StudentPicker from "./StudentPicker";
import { StudentOption } from "./studentSearchOptions";

const option = (rid: string, label: string, description: string): StudentOption => ({
  rid,
  uid: `u-${rid}`,
  label,
  summary: label,
  description,
  searchText: `${label} ${description}`.toLowerCase(),
});
const options = [option("r1", "김별", "12학년"), option("r2", "김솔", "10학년"), option("r3", "이하늘", "10학년")];

const Host = ({ recent = [] as StudentOption[] }) => {
  const [selected, setSelected] = useState<StudentOption>();
  return (
    <StudentPicker
      options={options}
      recent={recent}
      selected={selected}
      onSelect={setSelected}
      onClear={() => setSelected(undefined)}
      onClearRecent={jest.fn()}
    />
  );
};

describe("StudentPicker", () => {
  test("펼쳐도 입력 칸은 하나다", () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  test("입력 → 방향키 → Enter로 고르면 같은 자리가 이름표가 되고, ✕로 비운다", () => {
    render(<Host />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "10학년" } });
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("이하늘")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("");
  });

  test("한글을 조합하는 동안의 Enter로는 고르지 않는다", () => {
    render(<Host />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "김" } });
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  test("빈 칸에서는 최근 학생을, 없는 이름이면 결과 없음을 보인다", () => {
    render(<Host recent={[options[1]]} />);
    const input = screen.getByRole("combobox");
    fireEvent.click(input);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["김솔10학년"]);
    fireEvent.change(input, { target: { value: "없음" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("검색 결과가 없습니다")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByText("검색 결과가 없습니다")).toBeNull();
  });
});
