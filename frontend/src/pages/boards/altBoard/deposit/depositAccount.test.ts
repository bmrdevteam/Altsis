import type { TAltFormField } from "types/altForm";
import i18n from "i18n";
import { accountLine, amountText, BANK_CODES, bankName, depositPatch, fieldKindLabel, isDepositField, parseAmount, shareText } from "./depositAccount";

const value = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
const field = (extra: Partial<TAltFormField>) => ({ _id: "f", label: "", type: "content", ...extra } as TAltFormField);

test("복사할 계좌에는 화면 언어와 상관없이 한국어 은행 이름이 붙는다", async () => {
  expect(accountLine(value)).toBe("국민은행 000-0000-0000");
  expect(accountLine({ ...value, bank: "" })).toBe("000-0000-0000");
  await i18n.changeLanguage("en");
  expect(accountLine(value)).toBe("국민은행 000-0000-0000");
  await i18n.changeLanguage("ko");
});

test("공유할 글에는 있는 것만 적는다", () => {
  expect(shareText("버스비", value)).toBe("버스비 12,000원\n국민은행 000-0000-0000\n예시학교");
  expect(shareText(" ", { ...value, amount: undefined, holder: "" })).toBe("국민은행 000-0000-0000");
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
