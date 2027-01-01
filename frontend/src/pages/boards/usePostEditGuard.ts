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
  /** 이 화면에서 만든 글의 고치기 주소. 처음 저장한 뒤 그리로 주소만 바꾸는 것은 떠나는 것이 아니다. */
  ownPath?: (id: string) => string;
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
  /** 본문을 고칠 때마다 오른다. 저장하는 사이에 또 고쳤는지 견준다. */
  const contentEditsRef = useRef(0);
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

  /** 이 화면에서 방금 처음 저장해 생긴 글. 기준은 adopt가 이미 잡았다. */
  const adoptedRef = useRef<string>();
  // 같은 화면에서 다른 글로 바뀌면 기준을 새로 잡는다
  useEffect(() => {
    if (postId && adoptedRef.current === postId) return;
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
  const entersOwn = (to: any) => {
    const own = adoptedRef.current && inputRef.current.ownPath?.(adoptedRef.current);
    return !!own && String(typeof to === "string" ? to : to?.pathname ?? "").split(/[?#]/)[0].endsWith(own);
  };
  // 문서 탭 안에서도 쓰므로 다른 탭(# 변경)으로 가는 것도 떠나는 것으로 본다(#2583)
  useLeaveGuard(isDirty, !isLoading, undefined, (to, from) => leavesTab(to, from) && !entersOwn(to));

  const snapshot = () => ({ edits: contentEditsRef.current, meta: metaSnapshot() });
  /** 보낸 내용을 새 기준으로 잡는다. 그사이 더 고치지 않았으면 true */
  const settle = (sent: ReturnType<typeof snapshot>, revision?: number) => {
    baseRevisionRef.current = revision ?? baseRevisionRef.current;
    const clean = contentEditsRef.current === sent.edits;
    contentEditedRef.current = !clean;
    baselineRef.current = sent.meta;
    return clean;
  };

  return {
    markContentEdited: () => {
      contentEditedRef.current = true;
      contentEditsRef.current += 1;
    },
    /** 불러온 글의 revision을 기억한다 */
    setBaseRevision: (revision?: number) => {
      baseRevisionRef.current = revision ?? 0;
    },
    baseRevision: () => baseRevisionRef.current,
    /** 주소가 바뀌지 않는 이동(끼워 쓴 화면의 뒤로) 전에 묻는다. 나가도 되면 true */
    confirmLeave: () => !isDirty() || window.confirm(leaveMessage()),
    /** 새 글을 만들었으니 편집 화면으로 옮길 때 묻지 않는다 */
    markCreated: () => {
      savedRef.current = true;
    },
    /** 저장하려고 보내는 지금 내용 */
    snapshot,
    /** 새 글이 만들어졌고, 이 화면에서 그 글을 이어 고친다 */
    adopt: (id: string, sent: ReturnType<typeof snapshot>, revision?: number) => {
      adoptedRef.current = id;
      settle(sent, revision ?? 0);
    },
    /**
     * 충돌을 확인하며 저장한다. 사용자가 덮어쓰기를 취소하면 false.
     * 저장하면 보낸 내용을 새 기준으로 잡는다. 저장하는 사이에 고친 것은 저장하지 않은 것으로 남는다.
     * 돌려주는 값: 그만두면 null, 저장했으면 clean(그사이 더 고치지 않았는가).
     */
    update: async (upost: UPost, id: string, data: TPostUpdateData) => {
      const checked = { ...data, baseRevision: baseRevisionRef.current };
      const sent = snapshot();
      let saved;
      try {
        saved = await upost({ params: { _id: id }, data: checked });
      } catch (err) {
        const conflict = readPostConflict(err);
        if (!conflict) throw err;
        if (!window.confirm(postConflictMessage(conflict))) return null;
        saved = await upost({
          params: { _id: id },
          data: { ...checked, force: true },
        });
      }
      return { clean: settle(sent, saved?.post?.revision) };
    },
  };
}
