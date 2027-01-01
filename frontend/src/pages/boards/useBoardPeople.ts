import { useRef } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import type { TBoard } from "types/board";
import type { TChatUser } from "types/chat";

/** 고를 수 있는 사람 한 줄. 계정 목록에서 오면 비활성 표시도 함께 온다. */
export type TBoardPerson = Pick<TChatUser, "_id" | "userId" | "userName" | "profile"> & { isActive?: boolean };

type Board = Pick<TBoard, "_id" | "isDefault">;

/** 한 번에 보이는 찾은 사람 수(서버 /chats/users와 같다) */
const MAX_FOUND = 20;

/**
 * 보드 화면에서 사람을 고르거나 찾는 칸의 명단.
 * 학부모 전용 계정은 학교 명단을 읽지 않고 그 보드의 멤버에서 찾는다(서버 services/parentAccess.js와 짝).
 * 기본 보드는 멤버가 학교 전체라 학부모에게는 비워 둔다.
 */
export default function useBoardPeople() {
  const { BoardAPI, ChatAPI, UserAPI } = useAPIv2();
  const { currentSchool, currentSeason, currentUser } = useAuth();
  const isParent = currentUser?.isParent === true;
  const members = useRef<{ key: string; list: Promise<TBoardPerson[]> } | null>(null);

  const boardMembers = (board: Board): Promise<TBoardPerson[]> => {
    if (board.isDefault) return Promise.resolve([]);
    const season = currentSeason?._id;
    const key = `${board._id}:${season || ""}`;
    if (members.current?.key !== key) {
      const list = BoardAPI.RBoardMemberList({ params: { _id: board._id }, query: season ? { season } : undefined }).then(({ users }) =>
        users.map(({ user, userId, userName, profile }) => ({ _id: user, userId, userName, profile }))
      );
      list.catch(() => (members.current = null)); // 못 읽었으면 다음에 다시 읽는다
      members.current = { key, list };
    }
    return members.current.list;
  };

  /** 고를 수 있는 사람 모두 */
  const listPeople = async (board: Board): Promise<TBoardPerson[]> => {
    if (isParent) return boardMembers(board);
    const { users } = await UserAPI.RUsers({ query: { sid: currentSchool?.school } });
    return users || [];
  };

  /** 이름이나 아이디로 찾은 사람(나는 뺀다) */
  const searchPeople = async (board: Board, query: string): Promise<TBoardPerson[]> => {
    if (!isParent) {
      const { users } = await ChatAPI.RChatUsers({ query: { q: query, sid: currentSchool?.school || undefined } });
      return users || [];
    }
    const q = query.trim().toLowerCase();
    return (await boardMembers(board))
      .filter((one) => one._id !== currentUser?._id && [one.userName, one.userId].some((text) => text?.toLowerCase().includes(q)))
      .slice(0, MAX_FOUND);
  };

  return { listPeople, searchPeople };
}
