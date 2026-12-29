import i18n from "i18n";

/** 「템플릿으로 저장」한 뒤의 알림. 템플릿에 담기지 않은 그림·첨부가 있으면 몇 개인지 함께 알린다. */
export const templateSavedNotice = (left: number): string =>
  left > 0
    ? i18n.t("boards:activity.templateSavedLeft", { count: left })
    : i18n.t("boards:activity.templateSaved");
