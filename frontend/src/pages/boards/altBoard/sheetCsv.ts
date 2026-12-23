/**
 * 기록 CSV의 파일 형식: 머리글과 무거운 데이터를 대신하는 표시.
 * 화면 문구가 아니라 내보낸 파일을 다시 가져올 때 맞춰 보는 글자라 화면 언어와 상관없이 한국어로 둔다
 * (CSV를 언어별로 내보내는 일은 따로 한다).
 */
import i18n from "i18n";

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
