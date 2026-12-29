import { depositOf as sanitize, withoutAccount } from "../../src/services/depositAccount.js";
import { settleOptions } from "../../src/services/optionIds.js";
import { exportForTransfer, importFromTransfer } from "../../src/services/templateConverter/index.js";
import { BOARD_ACTIVITY } from "../../src/constants/templates.js";

const deposit = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
const depositOf = (value, type = "content") => sanitize({ type, deposit: value });
const activity = () => ({ title: "체험학습", fields: [{ _id: "a", label: "버스비", type: "content", permission: "respondent", content: "", deposit }], settings: {} });

describe("입금 계좌 다듬기", () => {
  test("맞는 값은 그대로 둔다", () => expect(depositOf(deposit)).toEqual(deposit));
  test("모르는 키와 틀린 모양은 버린다", () => {
    expect(depositOf({ bank: "국민", account: " 12-3a<4 ", holder: 7, amount: "x", url: "javascript:1" })).toEqual({ bank: "", account: "12-34", holder: "" });
    expect(depositOf({ ...deposit, bank: { $ne: 1 }, amount: -1 })).toEqual({ bank: "", account: deposit.account, holder: deposit.holder });
    expect(depositOf({ ...deposit, amount: 100_000_001 }).amount).toBeUndefined();
    expect(depositOf({ ...deposit, amount: 1.5 }).amount).toBeUndefined();
  });
  test("객체가 아니면 계좌 칸이 아니다", () => {
    for (const value of [undefined, null, "004", [], 3]) expect(depositOf(value)).toBeUndefined();
  });
  test("계좌를 비워도 금액은 남는다", () => expect(withoutAccount({ type: "content", deposit })).toEqual({ bank: "", account: "", holder: "", amount: 12000 }));
});

describe("활동을 옮길 때", () => {
  test("내려받기와 템플릿에는 계좌와 예금주가 실리지 않는다", () => {
    for (const purpose of ["file", "template"]) {
      const exported = exportForTransfer(BOARD_ACTIVITY, activity(), purpose);
      expect(JSON.stringify(exported)).not.toMatch(/000-0000|예시학교|"004"/);
      expect(exported.fields[0].deposit.amount).toBe(12000);
    }
  });
  test("같은 학원의 복제에는 그대로 옮긴다", () => {
    const values = importFromTransfer(BOARD_ACTIVITY, exportForTransfer(BOARD_ACTIVITY, activity(), "clone"), { trusted: true });
    expect(values.fields[0].deposit).toEqual(deposit);
  });
  test("파일에 적힌 계좌는 받지 않는다", () => {
    const values = importFromTransfer(BOARD_ACTIVITY, activity(), { academyId: "sample" });
    expect(values.fields[0].deposit).toEqual({ bank: "", account: "", holder: "", amount: 12000 });
  });
});

describe("금액을 고르는 입금 계좌", () => {
  const { amount, ...account } = deposit;
  const prices = [{ optionId: "a", amount: 12000 }, { optionId: "b", amount: 0 }];
  const choice = (extra = {}) => ({ _id: "f", label: "체험학습비", type: "radio", permission: "respondent", options: ["버스", "따로"], optionIds: ["a", "b"], deposit: { ...account, prices }, ...extra });
  const settled = (before, field, sentIds) => settleOptions(before, [field], { sentIds }).fields[0];
  const saved = new Map([["f", { texts: ["버스", "따로"], ids: ["a", "b"] }]]);

  test("선택 문항에만 보기의 금액을 두고, 다른 종류에는 계좌를 두지 않는다", () => {
    expect(depositOf({ ...deposit, prices: [...prices, { optionId: "c", amount: -1 }, { amount: 1 }, null] }, "radio")).toEqual({ ...account, prices });
    expect(depositOf({ ...deposit, prices }, "content")).toEqual(deposit);
    expect(depositOf(deposit, "text")).toBeUndefined();
  });
  test("보기 순서가 바뀌어도 금액이 그 보기에 남고, 지운 보기의 금액은 빠진다", () => {
    expect(settled(saved, choice({ options: ["따로", "버스"], optionIds: undefined }), false)).toMatchObject({ optionIds: ["b", "a"], deposit: { prices } });
    expect(settled(saved, choice({ options: ["버스"], optionIds: ["a"] }), true).deposit.prices).toEqual([prices[0]]);
  });
  test("번호를 보내지 않은 새 양식은 새 번호로 옮긴다", () => {
    const field = settled(new Map(), choice(), false);
    expect(field.deposit.prices).toEqual([{ optionId: field.optionIds[0], amount: 12000 }, { optionId: field.optionIds[1], amount: 0 }]);
  });
  test("복제와 내려받기에서도 금액이 같은 보기에 이어진다", () => {
    const form = { title: "체험학습", fields: [choice()], settings: {} };
    const clone = importFromTransfer(BOARD_ACTIVITY, exportForTransfer(BOARD_ACTIVITY, form, "clone"), { trusted: true }).fields[0];
    expect(clone.deposit).toEqual({ ...account, prices: [{ optionId: "o1", amount: 12000 }, { optionId: "o2", amount: 0 }] });
    const file = settled(new Map(), importFromTransfer(BOARD_ACTIVITY, exportForTransfer(BOARD_ACTIVITY, form, "file"), {}).fields[0], false);
    expect(file.deposit).toMatchObject({ account: "", prices: [{ optionId: file.optionIds[0], amount: 12000 }, { optionId: file.optionIds[1], amount: 0 }] });
  });
});
