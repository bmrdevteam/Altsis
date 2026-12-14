/** Alter 별 로고의 상태: 대기 / 작업 중 / 답변 직후 */
export type AlterStarState = "idle" | "working" | "answer";

/** 작업 중이 가장 우선이고, 답변 직후면 answer, 그 외는 idle */
export const alterStarState = ({
  isWorking,
  justAnswered,
}: {
  isWorking: boolean;
  justAnswered: boolean;
}): AlterStarState => {
  if (isWorking) return "working";
  if (justAnswered) return "answer";
  return "idle";
};

/** 답변 상태를 유지하는 시간 (그 뒤 idle) */
export const ALTER_STAR_ANSWER_MS = 1500;
