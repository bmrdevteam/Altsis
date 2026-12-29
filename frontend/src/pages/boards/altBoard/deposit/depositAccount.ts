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

/**
 * 은행 코드와 토스 이름. 키는 금융기관 코드이고 카카오페이가 이 코드를 받는다(카카오페이 계좌송금 앱링크 가이드 v1.0).
 * 값은 토스 송금 주소에 넣는 은행 이름이다. 토스는 모르는 이름이면 오류를 내므로 Android 기기에서
 * 은행이 채워진다고 알려진 이름만 두고, 알려지지 않은 은행은 null로 두어 토스를 보이지 않는다.
 */
const BANKS: Record<string, string | null> = {
  "004": "국민",
  "088": "신한",
  "020": "우리",
  "081": "하나",
  "011": "농협",
  "003": "기업",
  "090": "카카오뱅크",
  "092": "토스뱅크",
  "089": "케이뱅크",
  "045": "새마을",
  "048": "신협",
  "071": "우체국",
  "007": "수협",
  "023": "SC제일",
  "031": "대구",
  "032": "부산",
  "039": null,
  "034": null,
  "037": null,
  "035": null,
  "027": null,
  "002": null,
  "064": null,
  "050": null,
};

/** 많이 쓰는 순서. 객체의 키로 두면 숫자처럼 생긴 코드가 앞으로 나올 수 있어 따로 적는다. */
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

/** 계좌번호를 숫자만 남긴 것. 앱에 넘길 때 쓴다. */
const digits = (account: string) => account.replace(/[^0-9]/g, "");

export type TPayApp = { id: "kakaopay" | "toss"; url: string };

/**
 * 계좌와 금액을 채워 여는 앱 주소.
 * - 카카오페이: 공식 가이드의 형식(kakaopay://money/to/bank).
 * - 토스: 공식 문서가 없는 형식이라 언제든 바뀔 수 있다. 열리지 않아도 계좌는 이미 복사돼 있다.
 */
export const payApps = ({ bank, account, amount }: TDepositAccount): TPayApp[] => {
  const number = digits(account);
  if (!bank || !number) return [];
  const query = (values: Record<string, string>) =>
    Object.entries(values).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
  const won: Record<string, string> = amount ? { amount: String(amount) } : {};
  const toss = BANKS[bank];
  return [
    { id: "kakaopay", url: `kakaopay://money/to/bank?${query({ bank_code: bank, bank_account_number: number, ...won })}` },
    ...(toss ? [{ id: "toss" as const, url: `supertoss://send?${query({ bank: toss, accountNo: number, ...won })}` }] : []),
  ];
};
