import { renderToStaticMarkup } from "react-dom/server";
import { renderSelectOptions, selectOptionLabel, selectOptionValue } from "./selectOptions";

const html = (options?: Parameters<typeof renderSelectOptions>[0]) =>
  renderToStaticMarkup(<select>{renderSelectOptions(options)}</select>);

describe("표 고르기 칸의 선택지", () => {
  test("글자 목록은 전과 같이 값과 이름이 같다", () => {
    expect(html(["A", "B"])).toBe(
      '<select><option value=""></option><option value="A">A</option><option value="B">B</option></select>'
    );
    expect(selectOptionValue("A")).toBe("A");
    expect(selectOptionLabel("A")).toBe("A");
  });

  test("값과 이름을 따로 주면 값은 value에, 이름은 글로", () => {
    expect(html([{ value: "view", label: "조회" }, "기타"])).toBe(
      '<select><option value=""></option><option value="view">조회</option><option value="기타">기타</option></select>'
    );
  });

  test("선택지가 없어도 빈 선택지 하나는 있다", () => {
    expect(html()).toBe('<select><option value=""></option></select>');
    expect(html([])).toBe('<select><option value=""></option></select>');
  });
});
