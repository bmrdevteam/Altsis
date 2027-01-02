type TEvaluationValues = Record<string, unknown>;

/** 안 쓴 칸은 서버에는 없거나 null이고 표에는 빈 글로 온다. 숫자는 표를 거치며 글이 되기도 한다. */
const cellText = (value: unknown) => (value === undefined || value === null ? "" : String(value));

/**
 * 서버에 있는 값과 달라진 평가 항목만 고른다.
 * 안 고친 항목까지 보내면, 화면을 연 뒤 다른 교사가 저장한 항목이 이 화면의 옛 값으로 되돌아간다.
 */
export const changedEvaluation = (
  saved: TEvaluationValues | undefined,
  current: TEvaluationValues
): TEvaluationValues =>
  Object.fromEntries(
    Object.entries(current).filter(
      ([label, value]) => value !== undefined && cellText(value) !== cellText(saved?.[label])
    )
  );
