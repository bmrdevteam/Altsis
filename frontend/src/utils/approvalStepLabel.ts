/**
 * 결재 단계 이름을 화면에 그릴 때의 글.
 *
 * 순서로 붙인 기본 이름(「2차 승인」)은 한국어로 저장된다 — 서버가 글자로 판별해 순서가 바뀌면 다시 붙인다
 * (backend utils/approvalLineEdit.js의 isAutoStepLabel). 저장 값·입력 칸·Alter에 보내는 글은 그대로 두고,
 * **읽기 전용으로 그리는 자리에서만** 이 함수를 거친다. 사용자가 지은 이름은 있는 그대로 보인다.
 */
import i18n from "i18n";

/** 「숫자 + 글」, 「글 + 숫자」 꼴. 글은 정규식에 적지 않고 아래 상수와 통째로 견준다. */
const NUMBER_THEN_TEXT = /^(\d+)(\D+)$/;
const TEXT_THEN_NUMBER = /^(\D+)(\d+)$/;
/** 저장되는 기본 이름에서 숫자를 뗀 나머지(utils/approvalLine.ts·formApprovalGroup.ts의 기본값) */
const AUTO_KO = "차 승인";
/** 영어 화면의 양식 편집기가 붙여 저장한 기본 이름에서 숫자를 뗀 나머지 */
const AUTO_EN = "Approval step ";

/** 순서로 붙인 기본 이름이면 그 순서(글자 그대로), 아니면 null */
const autoStepNumber = (text: string): string | null => {
  const ko = NUMBER_THEN_TEXT.exec(text);
  if (ko && ko[2] === AUTO_KO) return ko[1];
  const en = TEXT_THEN_NUMBER.exec(text);
  if (en && en[1] === AUTO_EN) return en[2];
  return null;
};

/** 저장된 단계 이름 → 화면에 그릴 글. 빈 이름은 빈 글(부르는 쪽의 `|| 다른 이름`이 그대로 돈다). */
export const shownStepLabel = (label: string | null | undefined): string => {
  const text = String(label ?? "");
  const n = autoStepNumber(text);
  return n === null ? text : i18n.t("forms:builder.approval.stepDefault", { n });
};
