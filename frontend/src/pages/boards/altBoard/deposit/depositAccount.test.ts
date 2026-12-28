import type { TAltFormField } from "types/altForm";
import { amountText, BANK_CODES, bankName, depositPatch, fieldKindLabel, isDepositField, parseAmount, payApps } from "./depositAccount";

const value = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
const field = (extra: Partial<TAltFormField>) => ({ _id: "f", label: "", type: "content", ...extra } as TAltFormField);

test("앱 주소에 은행, 숫자만 남긴 계좌, 금액을 채운다", () => {
  expect(payApps(value)).toEqual([
    { id: "kakaopay", url: "kakaopay://money/to/bank?bank_code=004&bank_account_number=00000000000&amount=12000" },
    { id: "toss", url: `supertoss://send?bank=${encodeURIComponent("국민")}&accountNo=00000000000&amount=12000` },
  ]);
});

test("금액이 없으면 싣지 않고, 토스 이름을 모르는 은행은 토스를 뺀다", () => {
  expect(payApps({ ...value, amount: undefined, bank: "039" })).toEqual([
    { id: "kakaopay", url: "kakaopay://money/to/bank?bank_code=039&bank_account_number=00000000000" },
  ]);
});

test("은행이나 계좌가 비면 열 앱이 없다", () => {
  expect(payApps({ ...value, bank: "" })).toEqual([]);
  expect(payApps({ ...value, account: "-" })).toEqual([]);
});

test("은행마다 이름이 있고 겹치지 않는다", () => {
  expect(new Set(BANK_CODES).size).toBe(BANK_CODES.length);
  expect(BANK_CODES.filter((code) => !bankName(code))).toEqual([]);
  expect(bankName("999")).toBe("");
});

test("금액을 읽고 적는다", () => {
  expect(parseAmount("12,000원")).toBe(12000);
  expect(parseAmount("0")).toBe(0);
  expect(parseAmount("999999999")).toBe(100000000);
  expect(parseAmount("")).toBeUndefined();
  expect(amountText(12000)).toBe("12,000원");
});

test("계좌를 붙인 칸을 입금 계좌로 본다", () => {
  expect(isDepositField(field(depositPatch()))).toBe(true);
  expect(isDepositField(field({}))).toBe(false);
  expect(isDepositField(field({ type: "radio", deposit: value }))).toBe(true);
  expect(fieldKindLabel(field(depositPatch()))).toBe("입금 계좌");
  expect(fieldKindLabel(field({}))).toBe("안내 문서");
});
