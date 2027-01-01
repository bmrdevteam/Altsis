/** 만드는 화면: 이어 쓸 활동과 칸 설정 */
import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { TNextActivity } from "types/activityLink";
import type { TAltFormField } from "types/altForm";
import { CalcSettings, TableSettings } from "../answers/FieldAnswerSettings";
import NextSettings from "./NextSettings";

const field = (_id: string, label: string, type = "text", more = {}) => ({ _id, label, type, permission: "respondent", ...more }) as unknown as TAltFormField;
const settle = { _id: "정산", title: "지출 정산", fields: [field("s1", "제목"), field("s2", "물품"), field("s3", "쓴 금액", "number", { validation: { calc: { op: "sum" } } }), field("s4", "정산 상태", "select", { permission: "owner" })] };
const mockForms = jest.fn();
jest.mock("../formSource", () => ({ useFormSource: () => ({ AltFormAPI: { RAltForms: mockForms }, source: null }) }));

const TABLE = "| 품목 | 수량 | 단가 | 금액 |\n| --- | --- | --- | --- |\n|   |   |   |   |";

test("활동을 고르면 이름이 같은 칸이 이어지고, 셈하는 칸과 교사만 적는 칸은 나오지 않는다", async () => {
  mockForms.mockResolvedValue({ forms: [settle, { _id: "품의", title: "지출 품의", fields: [] }] });
  let saved: TNextActivity | null = null;
  const Host = () => {
    const [value, setValue] = useState<TNextActivity | null>(null);
    saved = value;
    return <NextSettings boardId="b" formId="품의" fields={[field("a1", "제목"), field("a2", "비고"), field("a3", "결재", "approval")]} value={value} onChange={setValue} />;
  };
  render(<Host />);
  await act(async () => undefined);
  const picker = screen.getByRole("combobox", { name: "이어 쓸 활동" });
  expect(within(picker).getAllByRole("option").map((one) => one.textContent)).toEqual(["없음", "지출 정산"]);
  fireEvent.change(picker, { target: { value: "정산" } });
  expect(saved).toMatchObject({ form: "정산", title: "지출 정산", when: "approved", map: [{ from: "a1", to: "s1", toLabel: "제목" }] });
  expect(screen.queryByRole("combobox", { name: "쓴 금액" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "물품" }), { target: { value: "a2" } });
  fireEvent.change(screen.getByRole("combobox", { name: "제목" }), { target: { value: "" } });
  expect(saved!.map).toEqual([{ from: "a2", to: "s2", toLabel: "물품" }]);
  fireEvent.change(picker, { target: { value: "" } });
  expect(saved).toBeNull();
});

test("표의 칸 이름을 보고 수량, 단가, 금액을 먼저 고른다", () => {
  const onChange = jest.fn();
  render(<TableSettings field={field("t", "물품", "docResponse", { content: TABLE, validation: { table: {} } })} fields={[]} onChange={onChange} />);
  fireEvent.click(screen.getByLabelText("금액 자동 계산"));
  expect(onChange).toHaveBeenCalledWith({ table: { product: { left: "수량", right: "단가", target: "금액" } } });
});

test("합계는 표의 칸을 고른다. 셈할 것이 없는 활동에는 설정이 없다", () => {
  const onChange = jest.fn();
  const sum = field("n", "합계", "number", { validation: { calc: { op: "sum", field: "", column: "" } } });
  render(<CalcSettings field={sum} fields={[sum, field("t", "물품", "docResponse", { content: TABLE })]} onChange={onChange} />);
  fireEvent.change(screen.getByRole("combobox", { name: "합계를 낼 표의 칸" }), { target: { value: JSON.stringify(["t", "금액"]) } });
  expect(onChange).toHaveBeenCalledWith({ calc: { op: "sum", field: "t", column: "금액" } });
  const { container } = render(<CalcSettings field={field("m", "인원", "number")} fields={[field("m", "인원", "number")]} onChange={onChange} />);
  expect(container).toBeEmptyDOMElement();
});
