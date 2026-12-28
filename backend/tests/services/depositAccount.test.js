import { depositOf, withoutAccount } from "../../src/services/depositAccount.js";
import { exportForTransfer, importFromTransfer } from "../../src/services/templateConverter/index.js";
import { BOARD_ACTIVITY } from "../../src/constants/templates.js";

const deposit = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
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
  test("계좌를 비워도 금액은 남는다", () => expect(withoutAccount(deposit)).toEqual({ bank: "", account: "", holder: "", amount: 12000 }));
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
