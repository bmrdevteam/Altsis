/**
 * 활동 초안이 본받는 견본(src/data/exemplars/activity/*.json). 형태마다 한 편이고, 모델이 내는 JSON과 같은 꼴로 보인다.
 * 활동 스킬(services/aiSkills.js)과 에이전트의 create_activity가 같은 견본을 쓴다. 문서 견본은 core/exemplars.js.
 * 신청·체크리스트·인터랙티브는 아직 견본이 없다. No domain imports.
 */
import { readFileSync } from "node:fs";

const read = (id) =>
  JSON.parse(readFileSync(new URL(`../../data/exemplars/activity/${id}.json`, import.meta.url), "utf8"));
const BY_TYPE = Object.freeze({
  quiz: read("quiz"),
  survey: read("survey"),
  assessment: read("assessment"),
  general: read("lesson"),
});

const RULE = `본받을 것은 짜임, 묻는 방식, 자세한 정도, 말투입니다. 견본의 주제·문항·수는 이번 일과 상관없으니 옮기지 않습니다. 주제에 맞는 문항을 새로 만드세요.
교사가 문항 수나 물을 것을 정했으면 그대로 따릅니다. 견본에 있다고 말하지 않은 문항을 더하지 않습니다. 받지 않은 날짜·장소·수량은 지어내지 않고, 그 항목이나 줄을 두지 않습니다.`;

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
  const when = formType === "general" ? " 이번 활동이 수업에서 하는 탐구나 학습 활동일 때만 이 짜임을 본받고, 그 밖의 일이면 견본을 잊으세요." : "";
  return `\n\n${noteOf(one, when, one.draft)}`;
};

/** create_activity가 받는 꼴(questions)로 보인 견본. 채점 기준표를 못 받는 도구라 퀴즈와 설문만 있다. */
export const activityToolExemplar = (kind) => {
  if (!["quiz", "survey"].includes(kind)) return "";
  const one = BY_TYPE[kind];
  const questions = one.draft.fields.map(({ label, type, options, correctAnswer, points }) => ({ label, type, options, answer: correctAnswer, points }));
  return noteOf(one, "", { title: one.draft.title, description: one.draft.description, kind, questions });
};
