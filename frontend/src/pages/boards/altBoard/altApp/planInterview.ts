export const CUSTOM_ANSWER = "직접 입력";
export const BUILD_ANSWER = "이대로 만들기";
export const CONTINUE_ANSWER = "더 이야기하기";

export type InterviewTurn = {
  message?: string;
  question?: string | null;
  options?: string[];
  multi?: boolean;
  readyToBuild?: boolean;
};

export type ChoiceView = {
  options: string[];
  multi: boolean;
  custom: boolean;
  confirm: boolean;
};

export function choiceView(turn: InterviewTurn | null | undefined): ChoiceView | null {
  if (!turn) return null;
  if (turn.readyToBuild) {
    return { options: [BUILD_ANSWER, CONTINUE_ANSWER], multi: false, custom: false, confirm: true };
  }
  const options = (Array.isArray(turn.options) ? turn.options : [])
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 5);
  if (options.length < 2 || options.length > 5) return null;
  return { options, multi: !!turn.multi, custom: true, confirm: false };
}
