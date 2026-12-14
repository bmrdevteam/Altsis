/**
 * 한 주를 정리한 답의 첫 줄에 어느 기간으로 봤는지 넣는다(#901).
 * get_my_day가 "답 첫 줄은 「이번 주(…) 일정입니다」처럼"이라고 일렀지만 모델이 두 번 빼먹었다
 * (12/13 「이번 주 일정입니다.」, 12/15 「이번 주 일정은 2학기 기말고사입니다.」). 도구가 남긴 기간으로 코드가 넣는다.
 */

const firstDate = (period) => String(period || "").match(/\d{1,2}월\s*\d{1,2}일/)?.[0] || "";

/** 답 첫 줄에 기간이 없으면 넣은 글. 이미 있으면 그대로. */
export const withWeekLead = (text, lead) => {
  const body = String(text || "");
  const period = String(lead?.period || "").trim();
  const word = String(lead?.word || "").trim();
  if (!body.trim() || !period || !word) return body;
  const [first, ...rest] = body.split("\n");
  const date = firstDate(period);
  if (date && first.replace(/\s+/g, "").includes(date.replace(/\s+/g, ""))) return body;
  const label = `${word.replace(/(이번|다음)\s?주/, "$1 주")}(${period})`;
  const at = first.indexOf(word);
  // 첫 줄이 「이번 주 …」로 시작하면 그 말 뒤에 기간을 붙이고, 아니면 기간 줄을 앞에 둔다.
  if (at >= 0 && at <= 4) return [`${first.slice(0, at)}${label}${first.slice(at + word.length)}`, ...rest].join("\n");
  return `${label} 일정입니다.\n\n${body}`;
};

export const WEEK_LEAD_STEP = {
  name: "week-lead",
  needsModel: false,
  applies: (state, env) => Boolean(env.mode === "chat" && env.turnFacts?.weekLead && state.result.text),
  run: (state, env) => {
    state.result.text = withWeekLead(state.result.text, env.turnFacts.weekLead);
    return state;
  },
};
