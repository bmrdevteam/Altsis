/**
 * 순서로 붙는 결재 단계 기본 이름.
 *
 * 한국어 화면의 양식 편집기는 「N차 승인」, 영어 화면은 "Approval step N"으로 저장한다
 * (프런트 사전 forms:builder.approval.stepDefault — 영어 낱말이 같은지는 tests/utils/approvalLineEdit.test.js가 지킨다).
 * 두 꼴 모두 「순서로 붙은 이름」으로 알아보고, 번호를 다시 붙일 때는 원래 이름과 같은 꼴로 붙인다.
 * 정규식에는 한글을 적지 않고 앞말·끝말을 글자로 견준다.
 */
const DIGITS = /^\d+$/;
const FORMS = Object.freeze({
  ko: { prefix: "", suffix: "차 승인" },
  en: { prefix: "Approval step ", suffix: "" },
});

/** 프런트 사전(forms:builder.approval.stepDefault)과 견주는 꼴: `{{n}}` 자리에 번호가 들어간다. */
export const autoStepTemplate = (form) => `${FORMS[form].prefix}{{n}}${FORMS[form].suffix}`;

/**
 * 순서로 붙은 이름이면 번호와 꼴을, 아니면 null.
 * @param {unknown} label
 * @returns {{ n: string, form: "ko" | "en" } | null}
 */
export function parseAutoStepLabel(label) {
  if (typeof label !== "string") return null;
  for (const [form, { prefix, suffix }] of Object.entries(FORMS)) {
    if (!label.startsWith(prefix) || !label.endsWith(suffix)) continue;
    const n = label.slice(prefix.length, label.length - suffix.length);
    if (DIGITS.test(n)) return { n, form };
  }
  return null;
}

/** 번호로 만든 기본 이름. 꼴을 모르면 한국어 꼴. */
export const autoStepLabel = (n, form = "ko") => {
  const { prefix, suffix } = FORMS[form] || FORMS.ko;
  return `${prefix}${n}${suffix}`;
};
