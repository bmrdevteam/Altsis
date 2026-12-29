import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { TAltFormField } from "types/altForm";
import { insertOptions, renameOption } from "../optionIds";
import { depositPatch } from "./depositAccount";
import { addChoice, hasChoices, priceAt, removeChoice, totalOf, withPrice } from "./depositChoices";
import DepositChoice from "./DepositChoice";
import DepositSettings from "./DepositSettings";

// jsdom에는 randomUUID가 없다
if (typeof globalThis.crypto?.randomUUID !== "function") {
  let n = 0;
  Object.defineProperty(globalThis, "crypto", { value: { randomUUID: () => `id-${(n += 1)}` }, configurable: true });
}

const nameOf = (n: number) => `옵션 ${n}`;
const account = { bank: "004", account: "000-0000-0000", holder: "예시학교" };
const single = (amount?: number) => ({ _id: "f", label: "버스비", permission: "respondent", ...depositPatch(), deposit: { ...account, amount } } as TAltFormField);
const priced = (type: "radio" | "multiSelect" = "radio") => {
  const base = { ...single(), type, options: ["버스", "점심", "따로 가기"], optionIds: ["a", "b", "c"] } as TAltFormField;
  return [12000, 8000, 0].reduce((field, amount, index) => withPrice(field, index, amount), base);
};

test("보기를 더하면 적어 둔 금액이 첫 보기의 금액이 된다", () => {
  const next = addChoice(single(12000), nameOf);
  expect(next).toMatchObject({ type: "radio", options: ["옵션 1", "옵션 2"] });
  expect([priceAt(next, 0), priceAt(next, 1)]).toEqual([12000, undefined]);
  expect(next.deposit).not.toHaveProperty("amount");
  expect(addChoice(next, nameOf).options).toHaveLength(3);
});

test("이름을 고치거나 사이에 끼워도 금액이 같은 보기에 남는다", () => {
  const renamed = renameOption([priced()], 0, 1, "도시락")[0];
  expect(priceAt(renamed, 1)).toBe(8000);
  const inserted = insertOptions(renamed, 0, ["새 보기"]);
  expect(inserted.options?.map((_, i) => priceAt(inserted, i))).toEqual([undefined, 12000, 8000, 0]);
});

test("보기를 지우면 그 금액만 빠지고, 다 지우면 금액이 하나인 칸이 된다", () => {
  const two = removeChoice(priced(), 0);
  expect(two.options?.map((_, i) => priceAt(two, i))).toEqual([8000, 0]);
  const one = removeChoice(removeChoice(two, 1), 0);
  expect(hasChoices(one)).toBe(false);
  expect(one).toMatchObject({ type: "content", deposit: { ...account, amount: 8000 } });
  expect(one.deposit).not.toHaveProperty("prices");
});

test("고른 금액을 더하고, 금액을 모르는 보기가 있으면 합을 내지 않는다", () => {
  expect(totalOf(priced(), "버스")).toBe(12000);
  expect(totalOf(priced("multiSelect"), ["버스", "점심"])).toBe(20000);
  expect(totalOf(priced(), "")).toBeUndefined();
  expect(totalOf(withPrice(priced("multiSelect"), 1, undefined), ["버스", "점심"])).toBeUndefined();
});

const Answer = ({ field, start }: { field: TAltFormField; start: string | string[] }) => {
  const [value, setValue] = useState<string | string[]>(start);
  return (
    <>
      <DepositChoice field={field} value={value} onChange={setValue} />
      <output>{JSON.stringify(value)}</output>
    </>
  );
};
const card = () => screen.getByRole("button", { name: /000-0000-0000/ });

test("하나를 골라야 계좌를 누를 수 있고, 낼 돈이 없으면 누를 수 없다", () => {
  render(<Answer field={priced()} start="" />);
  expect(card()).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: /점심/ }));
  expect(card()).toBeEnabled();
  expect(screen.getByText("8,000원", { selector: "strong" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: /따로 가기/ }));
  expect(card()).toBeDisabled();
});

test("여러 개를 고르면 더한 금액이 보이고 보기 순서로 저장한다", () => {
  render(<Answer field={priced("multiSelect")} start={[]} />);
  fireEvent.click(screen.getByRole("checkbox", { name: /점심/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /버스/ }));
  expect(screen.getByText("20,000원", { selector: "strong" })).toBeInTheDocument();
  expect(screen.getByText('["버스","점심"]')).toBeInTheDocument();
});

test("양식 만들기에서 보기와 금액을 적는다", () => {
  const Edit = () => {
    const [field, setField] = useState(single(12000));
    return (
      <>
        <DepositSettings field={field} onChange={setField} onRename={(at, text) => setField((prev) => renameOption([prev], 0, at, text)[0])} />
        <output>{JSON.stringify([field.type, field.options, field.options?.map((_, i) => priceAt(field, i))])}</output>
      </>
    );
  };
  render(<Edit />);
  fireEvent.click(screen.getByRole("button", { name: "옵션 추가" }));
  fireEvent.change(screen.getByLabelText("이름 2"), { target: { value: "버스와 점심" } });
  fireEvent.change(screen.getByLabelText("금액 2"), { target: { value: "20,000" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "여러 개" }));
  expect(screen.getByText('["multiSelect",["옵션 1","버스와 점심"],[12000,20000]]')).toBeInTheDocument();
});
