import { TBoard, TBoardMembers, TBoardPermission } from "types/board";
import { TPost } from "types/post";

const NO_GROUPS = { manager: false, teacher: false, student: false };

/**
 * 불러온 게시글의 읽기 권한을 글쓰기 화면 값으로 바꾼다.
 * permissionRead가 있으면 그대로, 없으면 예전 targetAudience를 바꿔 쓰고,
 * 둘 다 없으면 전체 공개(특정 대상 아님)다.
 */
export const readPostPermission = (
  post: Pick<TPost, "permissionRead" | "targetAudience">
): { useSpecific: boolean; permissionRead: TBoardMembers } => {
  if (post.permissionRead?.groups) {
    return { useSpecific: true, permissionRead: post.permissionRead };
  }
  const ta = post.targetAudience;
  if (ta?.type && ta.type !== "all") {
    if (ta.type === "custom" && ta.users) {
      return {
        useSpecific: true,
        permissionRead: {
          groups: { ...NO_GROUPS },
          users: ta.users.map((u) => ({
            user: u.user,
            userId: u.userId,
            userName: u.userName,
          })),
        },
      };
    }
    return {
      useSpecific: true,
      permissionRead: {
        groups: {
          manager: ta.type === "manager",
          teacher: ta.type === "teacher",
          student: ta.type === "student",
        },
        users: [],
      },
    };
  }
  return {
    useSpecific: false,
    permissionRead: { groups: { ...NO_GROUPS }, users: [] },
  };
};

type TTargetUser = { _id?: string; user?: string; userId?: string };

/**
 * 글의 「대상」으로 고를 수 있는 사람인가(#2668). 서버 services/boards.js validatePostPermission과 같은 규칙:
 * 학교 기본 보드는 누구나, 그 밖에는 만든 사람·멤버·작성자(예전 permissionRead·permissionWrite 예외 포함)·보드 역할이 있는 사람.
 * 학교 사용자 전체를 보여 주고 서버가 멤버만 받아, 고르고 저장하면 오류가 났다.
 */
export const postTargetCheck = (board?: Pick<TBoard, "isDefault" | "creatorId" | "members" | "writers" | "permissionRead" | "permissionWrite" | "altBoardRole"> | null) => {
  if (!board || board.isDefault) return () => true;
  const legacy = (permission?: TBoardPermission) => (permission?.exceptions || []).filter((e) => e.isAllowed);
  const listed = [...(board.members?.groups ? board.members.users || [] : legacy(board.permissionRead)), ...(board.writers?.groups ? board.writers.users || [] : legacy(board.permissionWrite))];
  const ids = new Set<string>([board.creatorId || "", ...listed.map((u) => u.userId || "")].filter(Boolean));
  return (u: TTargetUser) => Boolean((u.userId && ids.has(u.userId)) || board.altBoardRole?.[String(u.user || u._id || "")]);
};
