import { TBoardMembers } from "types/board";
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
