/**
 * 기록 CSV 읽기(#2614). 「CSV 다운로드」가 여러 줄 칸을 따옴표로 감싸 쓰므로, 파일 전체를 따옴표를 아는 해석기로 읽는다.
 * 예전에는 줄바꿈으로 먼저 잘라 여러 줄 답이 든 응답 하나가 둘로 갈라졌고, 응답자·제출일 열을 버렸다.
 */
export const parseCsvText = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
};

const SKIP = new Set(["#", "응답자", "제출일", "점수", "총점", "평가상태"]);
/** 「이름(아이디)」에서 아이디. 괄호가 없으면 글 전체를 아이디로 본다. */
const respondentIdOf = (text: string) => (text.match(/\(([^()]+)\)\s*$/)?.[1] ?? text).trim();

export type TSheetCsvRow = { data: Record<string, string>; respondentId?: string; submittedAt?: string };

/** 파일 글에서 가져올 응답들. */
export const sheetCsvRows = (text: string): TSheetCsvRow[] => {
  const [headers = [], ...body] = parseCsvText(text);
  const at = (name: string) => headers.findIndex((h) => h.trim() === name);
  const who = at("응답자");
  const when = at("제출일");
  return body
    .map((cells) => {
      const data: Record<string, string> = {};
      headers.forEach((h, j) => { if (h.trim() && !SKIP.has(h.trim())) data[h.trim()] = (cells[j] ?? "").trim(); });
      return { data, respondentId: who >= 0 && cells[who]?.trim() ? respondentIdOf(cells[who]) : undefined, submittedAt: when >= 0 ? cells[when]?.trim() || undefined : undefined };
    })
    .filter((r) => Object.values(r.data).some((v) => v));
};

/** 한글 엑셀이 「CSV(쉼표로 분리)」로 저장한 파일은 UTF-8이 아니다: UTF-8로 못 읽으면 EUC-KR로 읽는다. */
export const decodeCsvFile = (buffer: ArrayBuffer) => {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buffer); } catch { return new TextDecoder("euc-kr").decode(buffer); }
};

/** 내려받기의 제출일: 엑셀에서 읽기 쉽고 다시 올려도 읽히는 「YYYY-MM-DD HH:mm」(이 기기 시각). */
export const csvDateTime = (value: string | Date) => {
  const d = new Date(value);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
