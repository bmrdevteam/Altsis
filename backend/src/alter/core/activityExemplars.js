/**
 * 활동 초안이 본받는 견본(src/data/exemplars/activity/*.json). 형태마다 한 편이고, 모델이 내는 JSON과 같은 꼴로 보인다.
 * 활동 스킬(services/aiSkills.js)과 에이전트의 create_activity가 같은 견본을 쓴다. 문서 견본은 core/exemplars.js.
 * 체크리스트·인터랙티브는 카드에 없는 형태라 견본도 없다. No domain imports.
 */
import { readFileSync } from "node:fs";

const read = (id) =>
  JSON.parse(readFileSync(new URL(`../../data/exemplars/activity/${id}.json`, import.meta.url), "utf8"));
const BY_TYPE = Object.freeze({
  quiz: read("quiz"),
  survey: read("survey"),
  assessment: read("assessment"),
  general: read("lesson"),
  application: read("application"),
  aiTalk: read("aiTalk"),
  fieldwork: read("fieldwork"),
  sharing: read("sharing"),
  peerReview: read("peerReview"),
  log: read("log"),
  consent: read("consent"),
});

const RULE = `본받을 것은 짜임, 묻는 방식, 자세한 정도, 말투입니다. 견본의 주제·문항·수는 이번 일과 상관없으니 옮기지 않습니다. 주제에 맞는 문항을 새로 만드세요.
교사가 문항 수나 물을 것을 정했으면 그대로 따릅니다. 견본에 있다고 말하지 않은 문항을 더하지 않습니다. 받지 않은 날짜·장소·수량은 지어내지 않고, 그 항목이나 줄을 두지 않습니다.`;

/** 신청은 때·곳·인원을 모르면 신청할 수 없다. 받지 않은 것은 줄을 빼지 않고 교사가 채울 자리로 보인다(설문·수업 활동과 다른 점). */
const APPLY_RULE = ` 다만 신청하는 사람이 꼭 알아야 할 때, 곳, 인원, 신청 마감, 넘칠 때 뽑는 방법, 결과를 알리는 날은 받지 않았으면 그 줄의 내용 칸에 「(선생님이 채움)」만 적습니다. 문장 속에는 끼워 넣지 않습니다. 준비물·비용·대상은 받지 않았으면 줄을 두지 않습니다.
반이나 날짜를 고르는 문항은 고를 것이 둘 이상일 때만 둡니다. 공구·불·음식·운동처럼 조심할 것이 있는 일이면 알레르기나 불편한 점을 묻는 문항을 꼭 넣되 쓰지 않아도 되게 합니다. 그 밖에 준비와 진행에 쓸 것을 두세 가지 묻습니다.`;

/** 동의는 무엇에 하는지 모르고 할 수 없다. 받지 않은 값은 빼지 않고 교사가 채울 자리로 보인다. */
const CONSENT_RULE = ` 다만 동의하는 사람이 꼭 알아야 할 때, 곳, 비용, 돌려받는 돈, 다루는 개인정보와 지우는 날은 받지 않았으면 그 줄의 내용 칸에 「(선생님이 채움)」만 적습니다. 건강이나 사진처럼 이번 일에 필요 없는 것은 묻지 않습니다.`;
/** 형태마다 견본 앞에 덧붙이는 말 */
const WHEN = Object.freeze({
  general: " 이번 활동이 수업에서 하는 탐구나 학습 활동일 때만 이 짜임을 본받고, 그 밖의 일이면 견본을 잊으세요.",
  application: APPLY_RULE,
  consent: CONSENT_RULE,
});

const noteOf = (one, when, shown) => `## 잘 쓴 견본: ${one.name}
${RULE}${when}
이 견본이 좋은 까닭:
${one.why.map((line) => `- ${line}`).join("\n")}
<견본>
${JSON.stringify(shown)}
</견본>`;

/** 형태에 맞는 견본 한 편과 본받는 법. 없으면 "". */
export const activityExemplarNote = (formType) => {
  const one = BY_TYPE[formType];
  if (!one) return "";
  return `\n\n${noteOf(one, WHEN[formType] || "", one.draft)}`;
};

/** create_activity가 받는 꼴(questions)로 보인 견본. 채점 기준표를 못 받는 도구라 퀴즈·설문·신청만 있다. */
export const activityToolExemplar = (kind) => {
  if (!["quiz", "survey", "application"].includes(kind)) return "";
  const one = BY_TYPE[kind];
  const questions = one.draft.fields.map(({ label, type, options, correctAnswer, points, content }) => ({ label, type, options, answer: correctAnswer, points, content }));
  return noteOf(one, kind === "application" ? APPLY_RULE : "", { title: one.draft.title, description: one.draft.description, kind, questions });
};
