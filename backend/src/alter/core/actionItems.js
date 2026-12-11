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
const NEXT_MEETING = /^\s*(?:#{1,6}\s*|\*\*)?\s*(?:\d+[.)]\s*)?(?:다음|차기)\s*회의/;
const SKIP_LINE = /^\s*(?:\||#|참석|일시|장소|작성)/;

const cleanTask = (text) =>
  String(text || "")
    .replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "")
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
export const withActionTable = (text) => {
  const body = String(text || "");
  if (!body.trim() || TABLE_WITH_OWNER.test(body)) return body;
  const rows = actionItemRows(body);
  if (!rows.length) return body;
  const heading = /^#{1,6}\s/m.test(body) ? `${(body.match(/^(#{1,6})\s/m) || ["", "##"])[1]} 할 일` : "**할 일**";
  const table = [
    heading,
    "",
    "| 할 일 | 담당 | 기한 |",
    "| --- | --- | --- |",
    ...rows.map((row) => `| ${row.task} | ${row.owner} | ${row.due} |`),
  ].join("\n");
  const lines = body.split("\n");
  const at = lines.findIndex((line) => NEXT_MEETING.test(line));
  if (at < 0) return `${body.trimEnd()}\n\n${table}\n`;
  return [...lines.slice(0, at), table, "", ...lines.slice(at)].join("\n");
};
