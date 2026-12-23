import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/** 문서 탭에서 지금 읽는 문서를 브라우저 기록에 적어 두는 자리(history state). */
const DOCS_POST_STATE_KEY = "docsPost";

/** 기록에 적힌 「읽는 문서」. 없으면 null. */
export const docsPostOf = (state: unknown): string | null => {
  const value = (state as Record<string, unknown> | null)?.[DOCS_POST_STATE_KEY];
  return typeof value === "string" && value ? value : null;
};

type Options = {
  /** 지금 화면이 읽고 있는 문서. 목록이나 글쓰기면 null */
  viewingId: string | null;
  /** 글쓰기 중이면 기록이 바뀌어도 화면을 바꾸지 않는다(쓰던 글을 묻지 않고 닫지 않게) */
  locked: boolean;
  /** 화면을 그 문서 보기로 바꾼다 */
  showPost: (postId: string) => void;
  /** 화면을 목록으로 바꾼다 */
  showList: () => void;
  /** 뒤로 가기로 목록에 돌아왔을 때(목록 새로 읽기 등) */
  onBackToList?: () => void;
};

/**
 * 문서 탭에서 문서를 열면 기록을 한 칸 쌓아, 뒤로 가기가 보드 밖이 아니라 문서 목록으로 돌아오게 한다(#2575).
 * 활동 탭이 상세 화면을 열 때 기록을 쌓는 것(activityHistory.ts)과 같은 생각이다.
 * 주소는 바꾸지 않고 기록의 state에만 적으므로, 보드 화면과 수업에 끼운 문서 탭에서 똑같이 동작한다.
 */
export const useDocsViewHistory = ({
  viewingId,
  locked,
  showPost,
  showList,
  onBackToList,
}: Options) => {
  const location = useLocation();
  const navigate = useNavigate();
  const historyPostId = docsPostOf(location.state);

  // 기록이 바뀐 순간의 화면 상태로 판단한다(효과는 기록이 바뀔 때만 돈다).
  const latest = useRef({ viewingId, locked, showPost, showList, onBackToList });
  latest.current = { viewingId, locked, showPost, showList, onBackToList };

  useEffect(() => {
    const now = latest.current;
    if (now.locked) return;
    if (historyPostId && historyPostId !== now.viewingId) {
      // 앞으로 가기·새로 고침으로 기록에 문서가 다시 나타났다.
      now.showPost(historyPostId);
    } else if (!historyPostId && now.viewingId) {
      // 뒤로 가기로 기록에서 문서가 빠졌다.
      now.showList();
      now.onBackToList?.();
    }
  }, [historyPostId]);

  const here = `${location.pathname}${location.search}${location.hash}`;

  /** 문서를 연다: 목록에서 처음 열면 기록을 쌓고, 이미 문서를 보고 있었으면 그 칸을 바꿔 끼운다. */
  const viewPost = useCallback(
    (postId: string) => {
      latest.current.showPost(postId);
      if (historyPostId === postId) return;
      navigate(here, {
        replace: historyPostId != null,
        state: {
          ...((location.state as Record<string, unknown> | null) ?? {}),
          [DOCS_POST_STATE_KEY]: postId,
        },
      });
    },
    [navigate, here, historyPostId, location.state]
  );

  /** 목록으로 돌아간다: 문서를 열며 쌓은 칸이 있으면 되돌린다. */
  const closeToList = useCallback(() => {
    latest.current.showList();
    if (historyPostId != null) navigate(-1);
  }, [navigate, historyPostId]);

  return { viewPost, closeToList };
};
