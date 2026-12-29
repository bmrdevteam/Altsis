/**
 * 기록 CSV의 파일 형식: 머리글과 무거운 데이터를 대신하는 표시.
 * 화면 문구가 아니라 내보낸 파일을 다시 가져올 때 맞춰 보는 글자라 화면 언어와 상관없이 한국어로 둔다
 * (CSV를 언어별로 내보내는 일은 따로 한다).
 */
import i18n from "i18n";
import { screenParts } from "i18n/schoolTime";

export const CSV_HEADER = {
  no: "#",
  respondent: "응답자",
  score: "점수",
  total: "총점",
  assessment: "평가상태",
  submittedAt: "제출일",
} as const;

/** CSV 칸에 적는 상태 글자(승인·반려·확정…)는 어느 계정이 받아도 같게 한국어 사전에서 찾는다 */
export const csvT = i18n.getFixedT("ko", "forms");

/** 가져올 때 칸 값으로 읽지 않는 머리글 */
export const isCsvMetaHeader = (header: string): boolean =>
  header === CSV_HEADER.no || header === CSV_HEADER.respondent || header === CSV_HEADER.submittedAt;

/** CSV 내보내기용: base64 등 무거운 데이터 제거, 가독 가능한 텍스트 유지 */
export const sanitizeForCsvExport = (value: string): string => {
  let text = value;

  // 마크다운 이미지(data URI)
  text = text.replace(/!\[[^\]]*\]\(data:[^)]+\)/g, "[이미지]");
  // 마크다운 링크(data URI)
  text = text.replace(/\[[^\]]*\]\(data:[^)]+\)/g, "[첨부데이터]");
  // HTML img(data URI)
  text = text.replace(
    /<img\b[^>]*\bsrc=["']data:[^"']+["'][^>]*>/gi,
    "[이미지]"
  );
  // HTML table → 탭 구분 텍스트
  text = text.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, tableHtml) => {
    const rows: string[] = [];
    for (const rowMatch of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells: string[] = [];
      for (const cellMatch of rowMatch[1].matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )) {
        cells.push(
          cellMatch[1]
            .replace(/<[^>]+>/g, " ")
            .replace(/[^\S\n]+/g, " ")
            .trim()
        );
      }
      if (cells.length > 0) rows.push(cells.join("\t"));
    }
    return rows.join("\n");
  });
  // 남은 HTML 태그 제거(내용은 유지)
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/?(p|div|h[1-6]|li|blockquote)[^>]*>/gi, "\n");
  text = text.replace(/<[^>]+>/g, "");

  // 노출된 data URI blob
  text = text.replace(/data:image\/[^;,\s]+;[^,\s"')]+,[^)\s"'>]+/gi, "[이미지]");
  text = text.replace(/data:[^;,\s]+;[^,\s"')]+,[^)\s"'>]+/gi, "[첨부데이터]");

  // 같은 줄 공백 정리, 과도한 빈 줄만 축소(의도적 줄바꿈은 유지)
  text = text.replace(/[^\S\n]+/g, " ");
  text = text.replace(/\n{3,}/g, "\n\n");

  return text.trim();
};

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

// 번호·응답자·제출일과 내려받을 때 계산해 적은 점수·총점·평가상태는 응답 칸이 아니다.
const SKIP = new Set<string>(Object.values(CSV_HEADER));
/** 「이름(아이디)」에서 아이디. 괄호가 없으면 글 전체를 아이디로 본다. */
const respondentIdOf = (text: string) => (text.match(/\(([^()]+)\)\s*$/)?.[1] ?? text).trim();

export type TSheetCsvRow = { data: Record<string, string>; respondentId?: string; submittedAt?: string };

/** 파일 글에서 가져올 응답들. */
export const sheetCsvRows = (text: string): TSheetCsvRow[] => {
  const [headers = [], ...body] = parseCsvText(text);
  const at = (name: string) => headers.findIndex((h) => h.trim() === name);
  const who = at(CSV_HEADER.respondent);
  const when = at(CSV_HEADER.submittedAt);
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

/** 내려받기의 제출일: 엑셀에서 읽기 쉽고 다시 올려도 읽히는 「YYYY-MM-DD HH:mm」(시간대를 저장한 학원은 학교 시각, 아니면 이 기기 시각). */
export const csvDateTime = (value: string | Date) => {
  const d = screenParts(value);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.year}-${p(d.month)}-${p(d.day)} ${p(d.hour)}:${p(d.minute)}`;
};
