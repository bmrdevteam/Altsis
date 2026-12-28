import i18n from "i18n";

type TChecked = {
  /** 쓰기 전에 확인할 것 */
  checks?: string[];
  /** 걸려서 뺀 것과 까닭 */
  skipped?: string[];
  /** 자료에 없는 수 */
  numbers?: string[];
};

/** 초안을 넣기 전에 확인할 것들. 없으면 빈 목록 */
export const draftChecks = ({ checks = [], skipped = [], numbers = [] }: TChecked): string[] => [
  ...checks,
  ...skipped.map((why) => i18n.t("alter:sheet.skipped", { why })),
  ...(numbers.length ? [i18n.t("alter:site.strangeNumbers", { n: numbers.join(", ") })] : []),
];
