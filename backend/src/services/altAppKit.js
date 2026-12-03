/**
 * CLI와 평가가 함께 쓰는 로컬 검사. 규칙은 altAppCheck.js 한 곳이다.
 */
import { checkAppHtml } from "./altAppCheck.js";

export function collectionsFromManifest(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value.collections)) return value.collections;
  if (Array.isArray(value.dataNeeds)) return value.dataNeeds;
  if (value.manifest) return collectionsFromManifest(value.manifest);
  return null;
}

function slim(item) {
  return {
    rule: item.rule,
    line: item.line || 0,
    message: String(item.message || ""),
    fix: String(item.fix || ""),
  };
}

/** 저장하지 않는다. HTML은 결과에 넣지 않는다. */
export function reviewLocalHtml(html, collections) {
  const reviewed = checkAppHtml(typeof html === "string" ? html : "", {
    collections: Array.isArray(collections) ? collections : null,
  });
  return {
    rulesVersion: reviewed.rulesVersion,
    errors: reviewed.errors.map(slim),
    warnings: reviewed.warnings.map(slim),
  };
}

export function formatReview(reviewed) {
  const rows = [
    ...(reviewed?.errors || []).map((item) => ({ ...item, kind: "막힘" })),
    ...(reviewed?.warnings || []).map((item) => ({ ...item, kind: "경고" })),
  ];
  if (!rows.length) return "막히는 문제와 경고가 없습니다.\n";
  return `${rows.map((item) => {
    const line = item.line > 0 ? `${item.line}번째 줄` : "줄 번호 없음";
    return [`[${item.rule}] ${item.kind} · ${line}`, item.message, item.fix].filter(Boolean).join("\n");
  }).join("\n\n")}\n`;
}
