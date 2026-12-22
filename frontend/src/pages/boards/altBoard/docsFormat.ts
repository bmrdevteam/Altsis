import { TPost } from "types/post";

/** 문서의 읽기 대상을 짧은 글로 (목록 줄·보기 화면에서 같이 쓴다) */
export const formatPermissionRead = (post: TPost): string => {
  if (post.permissionRead?.users && post.permissionRead.users.length > 0) {
    return `지정(${post.permissionRead.users.length}명)`;
  }
  if (post.targetAudience) {
    switch (post.targetAudience.type) {
      case "manager":
        return "관리자";
      case "teacher":
        return "교사";
      case "student":
        return "학생";
      case "custom":
        return "지정";
      default:
        return "전체";
    }
  }
  return "전체";
};

export const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

/** 목록 칸처럼 좁은 곳에 쓰는 짧은 날짜 (예: 12. 08.) */
export const formatShortDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
  });

/**
 * 본문 첫 줄이 문서 제목과 같은 큰 제목(`# 제목`)이면 그 줄을 뺀다.
 * 보기 화면 머리에 제목이 이미 있어 같은 글이 두 번 보이는 것을 막는다(저장된 본문은 그대로).
 */
export const stripLeadingTitleHeading = (
  content: string,
  title?: string,
): string => {
  const wanted = (title || "").trim();
  if (!content || !wanted) return content || "";
  const match = content.match(/^\s*#[ \t]+([^\n]*?)[ \t]*#*[ \t]*(?:\n+|$)/);
  if (!match || match[1].trim() !== wanted) return content;
  return content.slice(match[0].length);
};
