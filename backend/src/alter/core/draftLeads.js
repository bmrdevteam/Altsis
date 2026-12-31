/**
 * 근거가 없어 쓰지 못한 평가 초안의 실마리(services/evaluationDraftLeads.js가 찾는다)를 보이는 글과, 그 글에 답한 말을 알아보는 규칙.
 * 메모 틀을 채워 보낸 말에는 「세특」도 수업 이름도 없다. 앞 답에서 수업과 항목을 이어받아 초안 스킬이 다시 맡게 한다.
 */

const STUDENTS = 10;
const SHOWN = 3;
const PART = " / ";
const BLANK = "___"; // 지난 대화에 남은 옛 틀
/** 빈칸 초안의 자리. 채우면 그대로 기록의 문장이 된다. 물음만 늘어놓은 메모 양식은 부탁한 초안이 아니었다(2026-12-31 비교 측정 vs-v03). */
const SLOTS = { proof: "[무엇으로 확인했는지]", seen: "[무엇을 살펴보거나 다루었는지]", way: "[어떻게 기록하거나 정리했는지]", grown: "[어떤 질문을 하거나 스스로 고쳤는지]", when: "[이 수업의 어느 활동에서]" };
const FRAMES = [`수업에서 ${SLOTS.seen} 살피고, ${SLOTS.way} 정리함.`, `그 과정에서 ${SLOTS.grown} 보임.`];
const UNKNOWN = "(모름)";
const CUT = "…";
/** 여러 수업에 똑같이 적힌 글은 수업 이름을 모아 한 번만 보인다. */
const grouped = (list = []) => {
  const byText = new Map();
  for (const { from, text } of list) byText.set(text, [...(byText.get(text) || []), from]);
  return [...byText].map(([text, from]) => `${from.join(", ")}: ${text}`);
};
/** 다른 수업에서 본 모습을 이 수업의 빈칸 문장으로. 학생마다 다른 실마리가 되고, 어느 활동인지 채우지 않으면 글에 들지 않는다. */
const seenBefore = (list = []) => {
  const text = list[0]?.text.replaceAll(PART, ", ") || "";
  return text && !text.endsWith(CUT) ? [`${SLOTS.when} ${text}${text.endsWith(".") ? "" : "."}`] : [];
};
const FRAMED = "지금 자료로 쓸 수 있는 데까지 잡은 빈칸 초안입니다. ";
const FILL = "아래를 아는 만큼만 채워 보내 주시면 그 내용으로 ";
const ENDING = " 초안을 씁니다.";

const cell = (list = []) => (list.length ? `${list.slice(0, SHOWN).join("<br>")}${list.length > SHOWN ? `<br>외 ${list.length - SHOWN}개` : ""}` : "없음").replaceAll("|", "/");

/**
 * 학생마다 찾은 것 표와, 자리를 채워 보내면 초안이 되는 문장 틀. 찾은 것이 하나도 없으면 빈 글이다.
 * @param {{ rows: { studentId: string, studentName: string }[], title: string, labels: string[], missed: Map<string, string[]>, elsewhere: Map<string, { from: string, text: string }[]> }} args
 */
export const leadsText = ({ rows = [], title = "", labels = [], missed = new Map(), elsewhere = new Map() }) => {
  const shown = rows.slice(0, STUDENTS);
  if (!shown.some(({ studentId }) => missed.has(studentId) || elsewhere.has(studentId))) return "";
  const nameOf = (row) => row.studentName || row.studentId;
  const table = [
    "| 학생 | 이 수업에서 내지 않은 활동 | 다른 수업에 적힌 기록 |",
    "|---|---|---|",
    ...shown.map((row) => `| ${nameOf(row)} | ${cell(missed.get(row.studentId))} | ${cell(grouped(elsewhere.get(row.studentId)))} |`),
  ];
  const memo = shown.map((row) => {
    const work = missed.get(row.studentId)?.[0];
    const before = seenBefore(elsewhere.get(row.studentId));
    return `- ${nameOf(row)}: ${[...(work ? [`「${work}」의 내용을 ${SLOTS.proof} 통해 보여 줌.`] : []), ...before, ...FRAMES.slice(0, before.length ? 1 : FRAMES.length)].join(PART)}`;
  });
  return [
    table.join("\n"),
    elsewhere.size ? "다른 수업의 기록은 그 수업에서 본 일이라 이 수업의 글에 넣지 않았습니다. 이 수업에서도 보신 모습이면 아래에서 어느 활동이었는지 채워 주시고, 아니면 그 문장은 지워 주세요." : "",
    `${FRAMED}${FILL}「${title}」 ${labels.join(", ")}${ENDING}\n\n${memo.join("\n")}`,
  ].filter(Boolean).join("\n\n");
};

const slotsIn = (part) => Object.values(SLOTS).filter((slot) => part.includes(slot));
const FRAME_SLOTS = [`${SLOTS.seen}${SLOTS.way}`, SLOTS.proof, SLOTS.grown, SLOTS.when];
/** 자리를 하나도 채우지 않은 문장. 일부만 채웠으면 남은 자리를 모르는 것으로 적어 살린다. */
const untouched = (part) => part.includes(BLANK) || FRAME_SLOTS.includes(slotsIn(part).join(""));
const known = (part) => slotsIn(part).reduce((text, slot) => text.replace(slot, UNKNOWN), part);

/** 「- 이름: 가 / 나」 한 줄. 채우지 않은 조각은 빼고, 이름만 남으면 줄째 뺀다. */
const filledLine = (line) => {
  const at = line.indexOf(":") + 1;
  const said = line.slice(at).split(PART).filter((part) => !untouched(part)).map(known).join(PART).trim();
  return said ? `${line.slice(0, at)} ${said}`.trim() : "";
};

/**
 * 앞 답의 메모 틀에 답한 말이면 이어 쓸 수업과 요청. 앞 답이 말한 학생의 이름이 이번 말에 있어야 한다.
 * memo는 틀의 꼴(「이름: 본 것」)로 적었는지다. 아니면 다른 일을 시키는 말일 수 있어 부르는 쪽이 한 번 더 본다.
 * @returns {{ course: string, request: string, memo: boolean } | null}
 */
export const answersLeads = (message, priorAnswer) => {
  const [before, after] = String(priorAnswer || "").split(FILL);
  if (!before || !after) return null;
  const end = after.indexOf("」");
  const course = after.slice(1, end);
  const labels = after.slice(end + 1, after.indexOf(ENDING)).trim();
  const names = after.split("\n").filter((line) => line.startsWith("- ")).map((line) => line.slice(2, line.indexOf(":")).trim()).filter(Boolean);
  const said = String(message || "").split("\n").map(filledLine).filter(Boolean).join("\n");
  if (!course || !names.some((name) => said.includes(name))) return null;
  return { course, request: `「${course}」 ${labels} 초안 써 줘.\n${said}`, memo: names.some((name) => said.includes(`${name}:`)) };
};
