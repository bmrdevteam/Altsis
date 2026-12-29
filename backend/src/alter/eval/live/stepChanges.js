/**
 * 측정 기록: 코드가 모델의 글을 어디서 어떻게 바꿨는가. 맞게 쓴 답을 우리 코드가 틀리게 바꾼 것을 찾는 데 쓴다
 * (2026-12-29 ch-36a: 문서와 답에 맞게 적은 「5월 5일(수)」를 답에서만 「(화)」로 바꿨는데, 최종 글만 남아 여덟 번을 지나쳤다).
 * 바뀐 줄만 남긴다. 줄 순서만 바뀐 것은 세지 않는다.
 */
const LINES_MAX = 12;
const LINE_CHARS = 300;

const linesOf = (text) => String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);
const missingIn = (lines, others) => {
  const have = new Set(others);
  return lines.filter((line) => !have.has(line));
};

/** @returns {{ out: string[], in: string[] } | null} out: 사라진 줄, in: 새로 생긴 줄. 같으면 null */
export const changedLines = (before, after) => {
  const [was, now] = [linesOf(before), linesOf(after)];
  const [out, into] = [missingIn(was, now), missingIn(now, was)];
  if (!out.length && !into.length) return null;
  const cut = (lines) => lines.slice(0, LINES_MAX).map((line) => line.slice(0, LINE_CHARS));
  return { out: cut(out), in: cut(into) };
};

/** 단계가 바꾼 것을 모은다. onStepChange를 가상 자료(ctx.deps)에 실어 보내고, 턴이 끝나면 rows를 읽는다. */
export const watchSteps = () => {
  const rows = [];
  const onStepChange = ({ step, needsModel, before, after }) => {
    for (const where of ["answer", "draft"]) {
      const lines = changedLines(before?.[where], after?.[where]);
      if (lines) rows.push({ step, where, ...(needsModel ? { model: true } : {}), ...lines });
    }
  };
  return { rows, onStepChange };
};
