/** 「신청 방식」 카드: 옛 설정이 맞는 방식으로 보이고, 고르면 문항에 적힌다. */
import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { TAltFormField } from "types/altForm";
import SignupCard from "./SignupCard";

const mockCombos = jest.fn();
jest.mock("hooks/useAPIv2", () => {
  const api = { AltSheetRowAPI: { RAltSheetRowAvailableCombinations: (p: any) => mockCombos(p) } };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const field = (label: string, type: string, mode?: string, allowedCount = 1): any => ({
  _id: label,
  label,
  type,
  permission: "respondent",
  options: ["select", "radio", "multiSelect"].includes(type) ? ["가", "나"] : [],
  ...(mode ? { duplicateCheck: { enabled: true, mode, allowedCount } } : {}),
});

let latest: TAltFormField[] = [];
const onSave = jest.fn();
const Host = ({ initial, formId }: { initial: TAltFormField[]; formId?: string }) => {
  const [fields, setFields] = useState(initial);
  latest = fields;
  return <SignupCard fields={fields} onChange={setFields} formId={formId} isDirty={false} onSave={onSave} />;
};
const guards = () => latest.filter((one) => one.duplicateCheck?.enabled).map((one) => [one._id, one.duplicateCheck!.mode, one.duplicateCheck!.allowedCount]);
const picked = () => screen.getByRole("radio", { checked: true }).querySelector("strong")!.textContent;
const pick = (name: RegExp) => fireEvent.click(screen.getByRole("radio", { name }));

beforeEach(() => {
  mockCombos.mockReset().mockResolvedValue({ combinations: [] });
  onSave.mockReset().mockResolvedValue("f1");
});

test("「기자재 신청」 같은 옛 양식은 자리 예약으로 보이고, 열기만 해서는 바뀌지 않는다", () => {
  const initial = [field("학년", "select"), field("날짜", "multiDate", "free"), field("교시", "multiSelect", "free"), field("기자재", "select", "free")];
  render(<Host initial={initial} />);
  expect(picked()).toBe("자리 예약");
  expect(screen.getByRole("spinbutton").parentElement!.textContent).toBe("모두 같은 신청은건까지");
  expect(latest).toBe(initial);
});

test("선착순을 고르고 받는 수를 적으면 그 문항에만 적힌다", () => {
  render(<Host initial={[field("동아리", "radio"), field("동기", "textarea")]} />);
  expect(picked()).toBe("제한 없음");
  pick(/선착순/);
  const limit = screen.getByRole("spinbutton");
  fireEvent.change(limit, { target: { value: "" } });
  expect((limit as HTMLInputElement).value).toBe("");
  fireEvent.change(limit, { target: { value: "20" } });
  expect(guards()).toEqual([["동아리", "free", 20]]);
  pick(/제한 없음/);
  expect(guards()).toEqual([]);
});

test("다른 방식을 눌러 보고 돌아오면 묶은 문항과 수가 그대로다", () => {
  const initial = [field("학년", "select"), field("날짜", "multiDate", "free", 2), field("교시", "multiSelect", "free", 2), field("강의실", "select", "free", 2)];
  render(<Host initial={initial} />);
  const before = guards();
  pick(/선착순/);
  expect(guards()).toEqual([["날짜", "free", 2]]);
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "20" } });
  pick(/정한 자리/);
  pick(/제한 없음/);
  pick(/자리 예약/);
  expect(guards()).toEqual(before);
  pick(/선착순/);
  expect(guards()).toEqual([["날짜", "free", 20]]);
});

test("자리 예약에서 문항을 빼고 더한다", () => {
  render(<Host initial={[field("날짜", "date", "free"), field("강의실", "select", "free"), field("교시", "radio")]} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "교시" } });
  expect(guards().map(([id]) => id)).toEqual(["날짜", "강의실", "교시"]);
  fireEvent.click(screen.getByRole("button", { name: "날짜 빼기" }));
  fireEvent.click(screen.getByRole("button", { name: "교시 빼기" }));
  expect(picked()).toBe("자리 예약"); // 하나만 남아도 고르던 방식이 저절로 바뀌지 않는다
});

test("정한 자리는 만들어 둔 자리를 보이고, 고친 것이 없으면 저장하지 않고 만들기 창을 연다", async () => {
  mockCombos.mockResolvedValue({ combinations: [{ values: { 시각: "15:00" }, total: 1, availableCount: 0 }, { values: { 시각: "15:20" }, total: 1, availableCount: 1 }] });
  render(<Host formId="f1" initial={[field("시각", "time", "preRegistration")]} />);
  expect(picked()).toBe("정한 자리");
  expect(await screen.findByText("2자리")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "자리 만들기" }));
  expect(within(await screen.findByRole("dialog")).getByRole("heading", { name: /시각/ })).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});
