/**
 * 강의계획서 초안이 본받는 견본(src/data/exemplars/syllabus/course.json). 강의계획서 스킬(services/aiSkills.js)이 쓴다.
 * 문서 견본은 core/exemplars.js, 활동 견본은 core/activityExemplars.js. No domain imports.
 */
import { readFileSync } from "node:fs";

const COURSE = Object.freeze(JSON.parse(readFileSync(new URL("../../data/exemplars/syllabus/course.json", import.meta.url), "utf8")));

const RULE = `본받을 것은 자세한 정도, 물음과 활동을 잇는 방식, 말투입니다. 견본의 주제·활동·수는 이번 수업과 상관없으니 옮기지 않습니다. 이번 주제에 맞는 물음과 활동, 자료를 새로 만드세요. 작년 계획서나 자료를 받았으면 거기 있는 활동을 이어서 쓰고, 견본에 나온 활동(재기, 평균 내기, 붙임쪽지 받기)을 끼워 넣지 않습니다.
결석·보충·다시 내기 같은 규칙은 받은 적이 없으면 쓰지 않습니다.
교사가 정한 주차 내용, 비율, 꼴이 먼저입니다. 받은 비율이 없으면 견본처럼 비율을 적지 말고 요소와 기준만 씁니다. 견본에 없는 이름의 칸도 같은 태도로 씁니다.
이 학교나 동네의 사정은 받은 적이 없으면 지어내지 말고, 그 나이 학생이 흔히 겪는 일로 시작합니다. 「역량 함양」, 「적극성」, 「성실히」처럼 어느 수업에나 붙는 말 대신 이번 수업에서 학생이 하는 일을 씁니다.`;

export const syllabusExemplarNote = () => `
## 잘 쓴 견본: ${COURSE.name}
${RULE}
이 견본이 좋은 까닭:
${COURSE.why.map((line) => `- ${line}`).join("\n")}
<견본>
${JSON.stringify({ items: COURSE.items })}
</견본>
`;
