/** 보드 활동으로 사용자에게 보여 주지 않는 앱. 기록은 지우지 않는다. */
export const isBoardAppActivity = (form: { kind?: string | null }) =>
  form.kind === "app";

export const withoutBoardAppActivities = <T extends { kind?: string | null }>(
  forms: T[]
): T[] => forms.filter((form) => !isBoardAppActivity(form));
