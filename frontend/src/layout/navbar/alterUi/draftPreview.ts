import i18n from "i18n";
import { fieldTypeLabel } from "pages/boards/altBoard/formFieldLabel";
import { normalizeApprovalValue } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { formatPeopleDraft, isPeopleDraft } from "utils/formResponsePeople";
import { answerPlainText } from "./answerExport";
import { TAlterSearchDraftResult } from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INTERACTIVE_FENCE_RE = /```(?:html-app|canvas)(?::(?:\d+|auto))?\b/;

const DOC_HTML_RE =
  /<(table|thead|tbody|tfoot|tr|td|th|colgroup|col)\b/i;

const STYLED_BLOCK_RE =
  /<(div|section|article|p|h[1-6]|ul|ol|li|span)\b[^>]*(?:style|class)\s*=/i;

export const RICH_TEXT_MIN = 240;

export const looksLikeUuid = (value: string) =>
  UUID_RE.test(String(value || "").trim());

export const hasInteractiveFence = (text: string) =>
  INTERACTIVE_FENCE_RE.test(String(text || ""));

export const looksLikeDocumentHtml = (text: string) => {
  const t = String(text || "");
  if (!t.includes("<")) return false;
  if (DOC_HTML_RE.test(t)) return true;
  if (STYLED_BLOCK_RE.test(t)) return true;
  const blocks = t.match(/<(div|p|h[1-6]|ul|ol|li|br)\b/gi);
  return (blocks?.length || 0) >= 3;
};

export const looksLikeRichDraftText = (text: string) => {
  const t = String(text || "");
  if (!t.trim()) return false;
  if (looksLikeDocumentHtml(t)) return true;
  if (/^#{1,6}\s+\S/m.test(t)) return true;
  if (/^\|.+\|/m.test(t)) return true;
  return t.length > RICH_TEXT_MIN;
};

export const firstHeadingFromContent = (text: string) => {
  const t = String(text || "").trim();
  if (!t) return "";
  const md = t.match(/^#{1,6}\s+(.+)$/m);
  if (md?.[1]) return md[1].replace(/<[^>]+>/g, "").trim();
  const html = t.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (html?.[1]) return html[1].replace(/<[^>]+>/g, "").trim();
  return "";
};

export { fieldTypeLabel };

export const previewFieldLabel = (
  fieldId: string,
  value: unknown,
  field?: { label?: string; type?: string } | null
) => {
  const raw = String(field?.label || "").trim();
  if (raw && !looksLikeUuid(raw)) return raw;
  const heading =
    typeof value === "string" ? firstHeadingFromContent(value) : "";
  if (heading) return heading;
  if (typeof value === "string" && !looksLikeDocumentHtml(value)) {
    const line = value.replace(/<[^>]+>/g, "").trim().split("\n")[0] || "";
    if (line.length > 1 && line.length < 80 && !looksLikeUuid(line)) {
      return line;
    }
  }
  const typed = fieldTypeLabel(field?.type);
  if (typed) return typed;
  if (raw) return raw;
  return looksLikeUuid(fieldId) ? i18n.t("alter:draft.cell") : fieldId;
};

export const formParserType = (
  formType?: string
): "timetable" | "syllabus" =>
  formType === "timetable" ? "timetable" : "syllabus";

export const csvEscape = (v: unknown) => {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

export const buildCsv = (
  columns: Array<{ key: string }>,
  rows: Array<Record<string, unknown>>
) => {
  const header = columns.map((c) => csvEscape(c.key)).join(",");
  const lines = rows.map((row) =>
    columns.map((c) => csvEscape(row[c.key])).join(",")
  );
  return [header, ...lines].join("\n");
};

export const buildSearchCsv = (draft: TAlterSearchDraftResult) => {
  const cols =
    draft.columns?.length > 0
      ? draft.columns
      : Object.keys(draft.rows?.[0] || {}).map((key) => ({ key }));
  return buildCsv(cols, draft.rows || []);
};

export const downloadCsv = (csv: string, filename: string) => {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export const stringifyDraftValue = (val: unknown) => {
  if (typeof val === "string") return val;
  if (val == null) return "";
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
};

const personName = (person: unknown) => {
  if (!person || typeof person !== "object") return "";
  const p = person as { userName?: string; userId?: string; user?: string };
  return String(p.userName || p.userId || p.user || "").trim();
};

export const looksLikeApprovalValue = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const steps = (value as { steps?: unknown }).steps;
  if (!Array.isArray(steps) || steps.length === 0) return false;
  return steps.some(
    (step) => step && typeof step === "object" && "approver" in step
  );
};

const looksLikeUserSelectValue = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(looksLikeUserSelectValue);
  if (!value || typeof value !== "object") return false;
  if (looksLikeApprovalValue(value)) return false;
  const p = value as { userName?: unknown; userId?: unknown };
  return Boolean(p.userName || p.userId);
};

const formatUserSelectText = (value: unknown): string => {
  if (Array.isArray(value)) {
    return value.map(formatUserSelectText).filter(Boolean).join(", ");
  }
  return personName(value);
};

export const formatDraftFieldText = (
  value: unknown,
  field?: { type?: string; approvalLine?: unknown } | null
) => {
  if (isPeopleDraft(value)) return formatPeopleDraft(value);
  if (field?.type === "approval" || looksLikeApprovalValue(value)) {
    const normalized = normalizeApprovalValue(value);
    const steps = normalized?.steps || [];
    const lines = steps.map((step, i) => {
      const label = String(shownStepLabel(step.label) || i18n.t("alter:draft.approvalStep", { n: i + 1 })).trim();
      const name = personName(step.approver);
      return name ? `${label} · ${name}` : label;
    });
    if (lines.length) return lines.join("\n");
    if (normalized?.overallStatus === "approved") return i18n.t("alter:draft.approvalSkipped");
  }
  if (field?.type === "userSelect" || looksLikeUserSelectValue(value)) {
    const names = formatUserSelectText(value);
    if (names) return names;
  }
  if (field?.type === "circulation") {
    const names = formatUserSelectText(value);
    if (names) return names;
  }
  return stringifyDraftValue(value);
};

/** 마크다운 파일 내려받기. 파일 이름의 금지 문자는 뺀다. */
export const downloadMarkdown = (filename: string, text: string) => {
  const safe = (filename || i18n.t("alter:draft.resultFile")).replace(/[\\/:*?"<>|]+/g, " ").trim() || i18n.t("alter:draft.resultFile");
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safe.endsWith(".md") ? safe : `${safe}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** 화면에 그리지 않은 본문(PDF용)에서 줄을 살려 글을 뽑는다. innerText는 숨긴 요소에서 줄을 잃는다. */
const BLOCK_TAG = /^(P|DIV|H[1-6]|LI|TR|PRE|BLOCKQUOTE|UL|OL|TABLE|SECTION)$/;
export const blockText = (node: Node): string => {
  if (node.nodeType === 3) return node.textContent || "";
  if (!(node instanceof HTMLElement) || node.getAttribute("aria-hidden") === "true") return "";
  if (node.tagName === "BR") return "\n";
  const inner = Array.from(node.childNodes).map(blockText).join(node.tagName === "TR" ? "\t" : "");
  return BLOCK_TAG.test(node.tagName) ? `\n${inner}\n` : inner;
};

/** 초안 글에서 읽을 글만 뽑는다(HTML 태그와 마크다운 기호를 걷는다). 결과 카드의 두 줄 미리보기와 줄 복사에 쓴다. */
export const plainDraftText = (text: string) => {
  const source = String(text || "");
  if (!looksLikeDocumentHtml(source)) return answerPlainText(source);
  const doc = new DOMParser().parseFromString(source, "text/html");
  return blockText(doc.body).replace(/\n{2,}/g, "\n").trim();
};
