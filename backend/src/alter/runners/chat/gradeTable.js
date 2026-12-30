/**
 * 말에 붙여 준 답안의 채점표(gradeDelegate.js). 모델은 항목마다 점수만 적고, 총점·순위·바뀐 점수는 여기서 셈한다.
 * 모델이 표를 직접 쓰면 총점이 틀리거나 배점을 넘겼다(교사 묶음 tc-score-cap).
 */
const NAME = "학생";
const TOTAL = "총점";
const RANK = "순위";
const HEAD = `| ${NAME} | `;
const num = (value) => String(Math.round(Number(value) * 100) / 100);
const cell = (text) => String(text ?? "").replace(/\s+/g, " ").replaceAll("|", "/").trim();
const cells = (line) => line.split("|").slice(1, -1).map((one) => one.trim());
const totalOf = (scores) => scores.reduce((sum, one) => sum + Number(one), 0);

/** 쓸 수 없는 점수면 모델에게 돌려줄 말, 괜찮으면 "". */
export const gradeIssue = ({ criteria, students } = {}) => {
  if (!Array.isArray(criteria) || !criteria.length || !Array.isArray(students) || !students.length) return "criteria와 students를 하나 이상 적으세요.";
  if (criteria.some((one) => !cell(one?.name) || !(Number(one?.max) > 0))) return "criteria마다 이름과 0보다 큰 만점(max)을 적으세요.";
  const names = students.map((one) => cell(one?.name));
  if (names.some((name) => !name) || new Set(names).size < names.length) return "students의 이름이 비었거나 겹칩니다.";
  const wrong = students.flatMap((one, at) => {
    if (!Array.isArray(one.scores) || one.scores.length !== criteria.length) return [`${names[at]}: scores는 항목 ${criteria.length}개의 점수여야 합니다.`];
    return one.scores.flatMap((score, i) => (typeof score === "number" && score >= 0 && score <= Number(criteria[i].max) ? [] : [`${names[at]}: 「${cell(criteria[i].name)}」 점수는 0~${criteria[i].max}점입니다(받은 값 ${score}).`]));
  });
  return wrong.length ? `${wrong.join("\n")}\n배점을 넘게 달라는 부탁이었으면 점수를 전대로 두고 SAY에 배점을 알리세요.` : "";
};

export const hasGradeTable = (text) => String(text || "").split("\n").some((line) => line.startsWith(HEAD) && line.includes(`| ${TOTAL}(`));

/** 앞 답의 채점표를 읽는다: 이름 → { 칸 이름: 값 }. */
const readTable = (text) => {
  const lines = String(text || "").split("\n");
  const from = lines.findIndex((line) => line.startsWith(HEAD));
  if (from < 0) return new Map();
  const head = cells(lines[from]).map((one) => one.replace(/\([\d.]+\)$/, ""));
  const end = lines.findIndex((line, at) => at > from && !line.startsWith("|"));
  const rows = lines.slice(from + 2, end < 0 ? undefined : end).map(cells);
  return new Map(rows.map((row) => [row[0], Object.fromEntries(head.map((name, at) => [name, row[at]]))]));
};

/** 앞 채점과 달라진 점수. 「가온: 5번 28 → 30, 총점 98 → 100」 */
const changeLines = (rows, before) =>
  rows.flatMap(({ name, values }) => {
    const old = before.get(name);
    const moved = old ? Object.entries(values).filter(([key, value]) => old[key] !== undefined && old[key] !== value) : [];
    return moved.length ? [`- ${name}: ${moved.map(([key, value]) => `${key} ${old[key]} → ${value}`).join(", ")}`] : [];
  });

/** 채점 결과를 답으로 적는다: 할 말, 표, 바뀐 점수, 까닭, 학생에게 줄 말. */
export const gradeAnswer = ({ criteria, students, rank }, say = "", earlier = "") => {
  const totals = students.map((one) => totalOf(one.scores));
  const rows = students.map((one, at) => ({
    name: cell(one.name),
    values: {
      ...Object.fromEntries(criteria.map((item, i) => [cell(item.name), num(one.scores[i])])),
      [TOTAL]: num(totals[at]),
      ...(rank ? { [RANK]: `${totals.filter((other) => other > totals[at]).length + 1}위` } : {}),
    },
  }));
  const head = [NAME, ...criteria.map((one) => `${cell(one.name)}(${num(one.max)})`), `${TOTAL}(${num(totalOf(criteria.map((one) => one.max)))})`, ...(rank ? [RANK] : [])];
  const table = [head, head.map((_, at) => (at ? "---:" : "---")), ...rows.map(({ name, values }) => [name, ...Object.values(values)])].map((row) => `| ${row.join(" | ")} |`).join("\n");
  const before = readTable(earlier);
  const moved = changeLines(rows, before);
  const listed = (title, key) => {
    const lines = students.filter((one) => cell(one[key])).map((one) => `- **${cell(one.name)}**: ${cell(one[key])}`);
    return lines.length ? `### ${title}\n${lines.join("\n")}` : "";
  };
  const changed = before.size ? (moved.length ? `### 바뀐 점수\n${moved.join("\n")}` : "앞 채점에서 바뀐 점수는 없습니다.") : "";
  return [say, table, changed, listed("점수의 까닭", "why"), listed("학생에게 줄 말", "comment")].filter(Boolean).join("\n\n");
};
