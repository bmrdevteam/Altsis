/**
 * 관리자 양식의 형태(core/draftShapes.js의 form)마다 견본 한 편(src/data/exemplars/shapes/form/*.json).
 * 견본은 양식 스킬이 내는 블록·칸 JSON 그대로이고, 학생 자료는 모두 자료 칸이다. 양식 스킬(services/formDraftSetup.js)이 쓴다. No domain imports.
 */
import { readFileSync } from "node:fs";
import { DRAFT_SHAPES, draftShape } from "./draftShapes.js";

/** 형태가 맞는 양식 종류. 적지 않은 형태는 출력 양식이다. */
const TYPES = Object.freeze({ timetable: "timetable", syllabus: "syllabus" });

/** 그 형태로 만들 수 있는 양식 종류(timetable·syllabus·print). 모르는 형태면 "" */
export const formShapeType = (id) => (draftShape("form", id) ? (Object.hasOwn(TYPES, id) ? TYPES[id] : "print") : "");

const read = (id) => JSON.parse(readFileSync(new URL(`../../data/exemplars/shapes/form/${id}.json`, import.meta.url), "utf8"));
const EXEMPLARS = Object.freeze(Object.fromEntries(DRAFT_SHAPES.form.map(({ id }) => [id, read(id)])));

const RULE = `본받을 것은 짜임, 칸의 종류, 자세한 정도, 말투입니다. 교사의 요청과 작성 지침이 견본보다 먼저입니다. 견본의 과목·시각·날짜·상 이름·문장은 이번 양식의 것으로 새로 씁니다.
견본의 「학교ID//…」는 꼴만 보이는 것입니다. 카탈로그에 있는 location만 쓰고, 이 학교에 자료가 없는 칸·줄·표는 두지 않습니다. 학생의 이름·성적·기록을 지어내 글로 적지 않습니다. 「○○학교」에는 이 학교 이름을 씁니다.
문단의 크기·굵기·정렬은 data의 fontSize·fontWeight·textAlign, 표의 바깥 테두리는 data의 borderWidth·borderColor·borderStyle(solid|double)로 적습니다.`;

/** 고른 형태의 견본과 본받는 법. 모르는 형태면 "" */
export const formExemplarNote = (id) => {
  const one = Object.hasOwn(EXEMPLARS, id) ? EXEMPLARS[id] : null;
  if (!one) return "";
  const lines = (list) => list.map((line) => `- ${line}`).join("\n");
  return `## 잘 쓴 견본: ${one.name}
교사가 고른 형태입니다. ${RULE}
${lines(one.also)}
이 견본이 좋은 까닭:
${lines(one.why)}
<견본>
${JSON.stringify(one.example)}
</견본>`;
};
