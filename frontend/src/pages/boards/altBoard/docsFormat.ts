import i18n from "i18n";
import { TPost } from "types/post";

/** 문서의 읽기 대상을 짧은 글로 (목록 줄·보기 화면에서 같이 쓴다) */
export const formatPermissionRead = (post: TPost): string => {
  if (post.permissionRead?.users && post.permissionRead.users.length > 0) {
    return i18n.t("boards:docs.perm.selectedCount", {
      count: post.permissionRead.users.length,
    });
  }
  if (post.targetAudience) {
    switch (post.targetAudience.type) {
      case "manager":
      case "teacher":
      case "student":
      case "custom":
        return i18n.t(`boards:docs.perm.${post.targetAudience.type}`);
      default:
        return i18n.t("boards:docs.perm.all");
    }
  }
  return i18n.t("boards:docs.perm.all");
};

// 날짜는 화면 언어에 맞춰 적는다(i18n/format.ts). 쓰던 곳이 그대로 가져가게 여기서 다시 내보낸다.
export { formatDate, formatShortDate } from "i18n/format";

/** 제목 비교용: 꾸밈 표시(굵게·링크·태그)와 공백 차이를 없앤 글만 남긴다 */
const plainHeadingText = (text: string): string =>
  text
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/&nbsp;/g, " ")
    .replace(/[*_~`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** 본문 맨 앞의 큰 제목 한 줄: `# 제목`, `<h1>제목</h1>`, `제목` 아래 `===` */
const LEADING_H1_PATTERNS = [
  /^\s*#[ \t]+([^\n]*?)[ \t]*#*[ \t]*(?:\n|$)/,
  /^\s*<h1\b[^>]*>([\s\S]*?)<\/h1>[ \t]*(?:\n|$)/i,
  /^\s*([^\n]+)\n=+[ \t]*(?:\n|$)/,
];

/**
 * 본문 첫 줄이 문서 제목과 같은 큰 제목이면 그 줄을 뺀다.
 * 보기 화면 머리에 제목이 이미 있어 같은 글이 두 번 보이는 것을 막는다(저장된 본문은 그대로).
 * 굵게·정렬처럼 꾸밈이 붙은 제목도 보이는 글이 같으면 같은 제목으로 본다.
 */
export const stripLeadingTitleHeading = (
  content: string,
  title?: string,
): string => {
  const wanted = plainHeadingText(title || "");
  if (!content || !wanted) return content || "";
  for (const pattern of LEADING_H1_PATTERNS) {
    const match = content.match(pattern);
    if (match && plainHeadingText(match[1]) === wanted) {
      return content.slice(match[0].length).replace(/^\n+/, "");
    }
  }
  return content;
};
