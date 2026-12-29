import i18n from "i18n";
import { intlLocale } from "i18n/format";
import type { TAltFormField, TDepositAccount } from "types/altForm";
import { shownTypeOf } from "../editorField/fieldEditor";
import { FIELD_TYPE_ICONS } from "../formBuilderPresets";
import type { FormIconName } from "../formIcons";
import { depositFieldLabel, fieldTypeLabel } from "../formFieldLabel";

/**
 * 활동의 「입금 계좌」 칸: 안내 문서(content)나, 금액을 고르면 선택 문항(radio·multiSelect)에 받는 계좌를 붙인 것.
 * 이 값을 모르는 화면에서도 그 종류의 칸으로 다뤄진다. 서버 쪽 짝은 backend/src/services/depositAccount.js.
 */
export const isDepositField = (field: Pick<TAltFormField, "deposit">): boolean => !!field.deposit;

/** 받는 금액의 상한(원). 서버와 같다 */
const MAX_AMOUNT = 100_000_000;

export const DEPOSIT_ICON: FormIconName = "account_balance";

/** 양식 편집 화면에 보일 칸 종류의 이름과 아이콘 */
export const fieldKindLabel = (field: TAltFormField): string =>
  isDepositField(field) ? depositFieldLabel() : fieldTypeLabel(shownTypeOf(field));
export const fieldKindIcon = (field: TAltFormField): FormIconName =>
  isDepositField(field) ? DEPOSIT_ICON : FIELD_TYPE_ICONS[shownTypeOf(field)];

/** 칸을 「입금 계좌」로 만드는 값 */
export const depositPatch = (): Partial<TAltFormField> => ({
  type: "content",
  content: "",
  attachments: [],
  links: [],
  required: false,
  options: [],
  optionIds: undefined,
  correctAnswer: undefined,
  points: 0,
  duplicateCheck: undefined,
  gradingMethod: undefined,
  deposit: { bank: "", account: "", holder: "" },
});

/** 금융기관 코드. 많이 쓰는 순서이고, 이름은 사전(forms:deposit.bank)에 있다. */
export const BANK_CODES = [
  "004", "088", "020", "081", "011", "003", "090", "092", "089", "045", "048", "071",
  "007", "023", "031", "032", "039", "034", "037", "035", "027", "002", "064", "050",
];

export const bankName = (code: string): string => {
  const key = `forms:deposit.bank.${code}`;
  return code && i18n.exists(key) ? i18n.t(key as "forms:deposit.bank.004") : "";
};

export const amountText = (amount: number): string =>
  i18n.t("forms:deposit.won", { n: new Intl.NumberFormat(intlLocale()).format(amount) });

/** 적은 글에서 금액을 읽는다. 비었으면 정하지 않은 것 */
export const parseAmount = (text: string): number | undefined => {
  const number = text.replace(/[^0-9]/g, "").slice(0, 9);
  return number ? Math.min(Number(number), MAX_AMOUNT) : undefined;
};

/**
 * 복사하고 공유할 계좌: 은행 이름과 계좌번호. 복사한 계좌를 알아보는 은행 앱이 은행까지 읽을 수 있게 한다.
 * 은행 앱이 읽는 글이라 화면이 영어여도 은행 이름은 한국어로 적는다.
 */
export const accountLine = ({ bank, account }: TDepositAccount): string =>
  [bank && i18n.t(`forms:deposit.bank.${bank}` as "forms:deposit.bank.004", { lng: "ko" }), account].filter(Boolean).join(" ");

/** 공유할 글: 무엇의 얼마, 계좌, 예금주 */
export const shareText = (label: string, value: TDepositAccount): string =>
  [[label.trim(), value.amount ? amountText(value.amount) : ""].filter(Boolean).join(" "), accountLine(value), value.holder].filter(Boolean).join("\n");
