/**
 * 회의록의 할 일 표(할 일 | 담당 | 기한)를 본문의 결정 문장에서 코드가 만든다. No domain imports.
 *
 * 회의록 계약에는 할 일 표가 있고 검토가 빠짐을 짚지만, 저가 모델 검토는 실행마다 표를 넣었다 뺐다 했다
 * (2026-12-11 8차에는 표가 있었고 9차에는 담당·기한이 결정 목록 문장 속에 섞여 표가 사라짐).
 * 본문에 "○부장 담당"처럼 담당이 적힌 줄이 있으면 그 줄들로 표를 만들어 넣는다. 담당이 없으면 만들지 않는다
 * (담당을 지어내지 않는다).
 */

const DATE_TOKEN =
  /(?:\d{4}\s*년\s*)?\d{1,2}\s*월\s*\d{1,2}\s*일(?:\s*\([월화수목금토일]\))?|\d{4}[-.]\s*\d{1,2}[-.]\s*\d{1,2}\.?(?:\s*\([월화수목금토일]\))?|\d{1,2}\/\d{1,2}(?:\s*\([월화수목금토일]\))?/;
// "○부장 담당", "○선생님이 담당", "(담당: ○선생)", "담당자 ○부장"
const OWNER_BEFORE = /[,，·]?\s*([^\s,，·()（）:：]{1,15}?)(?:이|가)?\s+담당(?:\s*(?:함|합니다|하기로\s*함|하기로\s*했다|예정))?(?=$|[\s,，.)。])/;
const OWNER_AFTER = /[,，·]?\s*\(?\s*담당(?:자)?\s*[:：]\s*([^\s,，·()（）]{1,15})\s*\)?/;
const TABLE_WITH_OWNER = /\|[^\n]*담당[^\n]*\|/;
const DUE = "기한";
const DUE_LABELS = [DUE, `${DUE}:`, `${DUE}：`]; // 날짜를 뗀 자리에 남은 이름표
const TODO = "할 일";
const isHeading = (line) => /^#{1,6}\s/.test(line);
const NEXT_MEETING = /^\s*(?:#{1,6}\s*|\*\*)?\s*(?:\d+[.)]\s*)?(?:다음|차기)\s*회의/;
const SKIP_LINE = /^\s*(?:\||#|참석|일시|장소|작성)/;

const cleanTask = (text) =>
  String(text || "")
    .replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "")
    .replace(/^\[[ xX]\]\s*/, "")
    .replace(/\*\*/g, "")
    .replace(/^[^:：]{1,20}[:：]\s*(?=\S)/, (head) => (/담당|기한/.test(head) ? "" : head))
    .replace(/(^|\s)까지(?:로|는)?(?=\s|$|[,，.])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*[,，·]\s*$/g, "")
    .replace(/^\s*[,，·]\s*/g, "")
    .replace(/\s+([,.])/g, "$1")
    .replace(/[.。]\s*$/, "")
    .trim();

/**
 * 본문에서 담당이 적힌 결정 줄을 할 일로 읽는다.
 * @returns {{ task: string, owner: string, due: string }[]}
 */
export const actionItemRows = (text) => {
  const rows = [];
  const seen = new Set();
  for (const raw of String(text || "").split("\n")) {
    const bare = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "").replace(/\*\*/g, "");
    if (!raw.trim() || SKIP_LINE.test(raw) || SKIP_LINE.test(bare) || !/담당/.test(raw)) continue;
    // 한 줄에 결정이 여럿이면(" / "로 이음) 나눠 본다.
    for (const part of raw.split(/\s+\/\s+|;\s*/)) {
      const after = part.match(OWNER_AFTER);
      const before = after ? null : part.match(OWNER_BEFORE);
      const owner = (after?.[1] || before?.[1] || "").replace(/[.。]$/, "");
      if (!owner || /^(?:업무|부서|교사|선생님|미정|없음)$/.test(owner)) continue;
      const date = part.match(DATE_TOKEN);
      let task = part.replace((after || before)[0], " ");
      if (date) task = task.replace(date[0], " ");
      task = cleanTask(task);
      if (DUE_LABELS.some((label) => task.endsWith(label))) task = cleanTask(task.slice(0, task.lastIndexOf(DUE)));
      if (!task || task.length > 80) continue;
      const key = `${task}|${owner}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ task, owner, due: date ? date[0].replace(/\s+(?=\()/, "") : "정하지 않음" });
    }
  }
  return rows.slice(0, 8);
};

/**
 * 회의록 본문에 담당이 있는 할 일 표가 없으면 결정 줄에서 만든 표를 '다음 회의' 앞(없으면 끝)에 넣는다.
 * @param {string} text
 */
// 담당은 있는데 기한 칸이 없는 표에 기한 칸을 붙인다. 기한은 그 할 일을 적은 본문 줄의 날짜에서 찾고, 없으면 '미정'.
// 저가 모델이 표를 직접 그리면서 기한 칸을 빼먹었다(2026-12-12 실측: '| 할 일 | 담당 |'만 남음).
const cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const withDueColumn = (body) => {
  const lines = body.split("\n");
  const at = lines.findIndex((line) => /^\s*\|/.test(line) && /담당/.test(line));
  if (at < 0 || !/^\s*\|[\s:|-]+\|?\s*$/.test(lines[at + 1] || "")) return body;
  const head = cellsOf(lines[at]);
  const taskAt = Math.max(0, head.findIndex((c) => /할\s*일|업무|내용|항목/.test(c)));
  const dueAt = head.findIndex((c) => /기한|마감|언제까지/.test(c));
  const others = lines.filter((_l, i) => i < at || i > at + 1);
  const dueFor = (task) => {
    // 표의 할 일은 본문 문장을 줄인 말이라("버스 예약" ← "버스는 … 예약하기로") 낱말 앞머리가 다 든 줄을 찾는다.
    const stems = task.replace(/\*\*/g, "").split(/\s+/).filter((w) => w.length >= 2).map((w) => w.slice(0, 2));
    if (!stems.length) return "미정";
    const line = others.find((l) => !/^\s*\|/.test(l) && DATE_TOKEN.test(l) && stems.every((w) => l.includes(w)));
    return line ? line.match(DATE_TOKEN)[0].replace(/\s+(?=\()/, "") : "미정";
  };
  const out = [...lines];
  if (dueAt < 0) {
    out[at] = `| ${head.join(" | ")} | 기한 |`;
    out[at + 1] = `| ${head.map(() => "---").join(" | ")} | --- |`;
  }
  for (let i = at + 2; i < lines.length && /^\s*\|/.test(lines[i]); i += 1) {
    const cells = cellsOf(lines[i]);
    // 기한 칸이 있으면 빈 칸만 채운다(모델이 칸을 두고 비워 둔 경우).
    if (dueAt >= 0) {
      if (cells[dueAt] !== undefined && cells[dueAt] !== "") continue;
      while (cells.length <= dueAt) cells.push("");
      cells[dueAt] = dueFor(cells[taskAt] || "");
      out[i] = `| ${cells.join(" | ")} |`;
    } else out[i] = `| ${cells.join(" | ")} | ${dueFor(cells[taskAt] || "")} |`;
  }
  return out.join("\n");
};

export const withActionTable = (text) => {
  const body = String(text || "");
  if (TABLE_WITH_OWNER.test(body)) return withDueColumn(body);
  if (!body.trim()) return body;
  const rows = actionItemRows(body);
  if (!rows.length) return body;
  const lines = body.split("\n");
  const levels = lines.filter(isHeading).map((line) => line.split(/\s/)[0]);
  const heading = levels.length ? `${levels[1] || levels[0]} ${TODO}` : `**${TODO}**`; // 첫 제목은 문서 제목일 수 있어 그다음 제목의 단계를 쓴다
  const rowsTable = [
    "| 할 일 | 담당 | 기한 |",
    "| --- | --- | --- |",
    ...rows.map((row) => `| ${row.task} | ${row.owner} | ${row.due} |`),
  ];
  // 할 일을 목록으로 이미 적은 칸이 있으면 그 목록을 표로 바꾼다. 끝에 또 붙이면 할 일이 두 번 나온다(2026-12-26 스킬 측정).
  const own = lines.findIndex((line) => isHeading(line) && line.trim().endsWith(TODO));
  if (own >= 0) {
    const next = lines.findIndex((line, i) => i > own && isHeading(line));
    const end = next < 0 ? lines.length : next;
    const kept = lines.slice(own + 1, end).filter((line) => line.trim() && !actionItemRows(line).length);
    return [...lines.slice(0, own + 1), "", ...rowsTable, "", ...(kept.length ? [...kept, ""] : []), ...lines.slice(end)].join("\n");
  }
  const table = [heading, "", ...rowsTable].join("\n");
  const at = lines.findIndex((line) => NEXT_MEETING.test(line));
  if (at < 0) return `${body.trimEnd()}\n\n${table}\n`;
  return [...lines.slice(0, at), table, "", ...lines.slice(at)].join("\n");
};
