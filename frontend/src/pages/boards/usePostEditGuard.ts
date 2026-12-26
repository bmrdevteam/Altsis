import { useEffect, useRef } from "react";
import useLeaveGuard, { leaveMessage, leavesTab } from "hooks/useLeaveGuard";
import { TBoardMembers } from "types/board";
import { TPostAttachment, TPostUpdateData } from "types/post";
import { postConflictMessage, readPostConflict } from "utils/postConflict";

type Input = {
  isLoading: boolean;
  postId?: string;
  title: string;
  content: string;
  attachments: TPostAttachment[];
  useSpecificPermission: boolean;
  permissionRead: TBoardMembers;
  /** 새 문서의 시트·홈페이지에 쓴 것이 있는가 */
  hasUnsavedSource?: () => boolean;
};

type UPost = (props: {
  params: { _id: string };
  data: TPostUpdateData;
}) => Promise<{ post: { revision?: number } }>;

/**
 * 게시글 글쓰기 화면의 나가기 경고와 동시 수정 감지.
 *
 * - 본문은 사용자(또는 Alter)가 직접 고쳤을 때만 센다(markContentEdited).
 *   불러오기·특수 노드 변환으로 바뀐 것은 세지 않는다.
 * - 제목·첨부·읽기 권한은 불러온 직후 값과 비교한다.
 * - 새 글은 쓴 것이 하나라도 있으면 고친 것으로 본다.
 * - 저장할 때 불러온 revision을 보내고, 그사이 다른 저장이 있었으면 덮어쓸지 묻는다.
 */
export default function usePostEditGuard(input: Input) {
  const { isLoading, postId } = input;
  const isEditMode = !!postId;
  const inputRef = useRef(input);
  inputRef.current = input;

  const contentEditedRef = useRef(false);
  const baseRevisionRef = useRef(0);
  const baselineRef = useRef<string | null>(null);
  const savedRef = useRef(false);

  const metaSnapshot = () => {
    const i = inputRef.current;
    return JSON.stringify({
      title: i.title,
      attachments: i.attachments.map((a) => a.key || a.url),
      useSpecificPermission: i.useSpecificPermission,
      permissionRead: i.permissionRead,
    });
  };

  // 같은 화면에서 다른 글로 바뀌면 기준을 새로 잡는다
  useEffect(() => {
    savedRef.current = false;
    contentEditedRef.current = false;
    baselineRef.current = null;
  }, [postId]);
  useEffect(() => {
    if (!isLoading && baselineRef.current === null) {
      baselineRef.current = metaSnapshot();
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = () => {
    if (inputRef.current.isLoading || savedRef.current) return false;
    if (!isEditMode) {
      const i = inputRef.current;
      return !!(i.title.trim() || i.content.trim() || i.attachments.length || i.hasUnsavedSource?.());
    }
    return (
      contentEditedRef.current ||
      (baselineRef.current !== null && metaSnapshot() !== baselineRef.current)
    );
  };
  // 문서 탭 안에서도 쓰므로 다른 탭(# 변경)으로 가는 것도 떠나는 것으로 본다(#2583)
  useLeaveGuard(isDirty, !isLoading, undefined, leavesTab);

  return {
    markContentEdited: () => {
      contentEditedRef.current = true;
    },
    /** 불러온 글의 revision을 기억한다 */
    setBaseRevision: (revision?: number) => {
      baseRevisionRef.current = revision ?? 0;
    },
    /** 주소가 바뀌지 않는 이동(끼워 쓴 화면의 뒤로) 전에 묻는다. 나가도 되면 true */
    confirmLeave: () => !isDirty() || window.confirm(leaveMessage()),
    /** 새 글을 만들었으니 편집 화면으로 옮길 때 묻지 않는다 */
    markCreated: () => {
      savedRef.current = true;
    },
    /**
     * 충돌을 확인하며 저장한다. 사용자가 덮어쓰기를 취소하면 false.
     * 저장하면 지금 내용을 새 기준으로 잡는다.
     */
    update: async (upost: UPost, id: string, data: TPostUpdateData) => {
      const checked = { ...data, baseRevision: baseRevisionRef.current };
      let saved;
      try {
        saved = await upost({ params: { _id: id }, data: checked });
      } catch (err) {
        const conflict = readPostConflict(err);
        if (!conflict) throw err;
        if (!window.confirm(postConflictMessage(conflict))) return false;
        saved = await upost({
          params: { _id: id },
          data: { ...checked, force: true },
        });
      }
      baseRevisionRef.current = saved?.post?.revision ?? baseRevisionRef.current;
      contentEditedRef.current = false;
      baselineRef.current = metaSnapshot();
      return true;
    },
  };
}
