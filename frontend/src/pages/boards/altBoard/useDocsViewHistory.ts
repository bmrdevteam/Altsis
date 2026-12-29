import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import type { TDocStart } from "../postMode/docStart";

/** 문서 탭에서 지금 읽는 문서를 브라우저 기록에 적어 두는 자리(history state). */
const DOCS_POST_STATE_KEY = "docsPost";
/** 지금 쓰는 문서를 적어 두는 자리. 새 문서면 빈 글이다. */
const DOCS_COMPOSE_STATE_KEY = "docsCompose";

/** 문서 탭이 보이는 화면. 목록 말고는 기록에 한 칸을 쓴다. */
export type TDocsScreen =
  | { kind: "list" }
  | { kind: "view"; postId: string }
  | ({ kind: "compose"; postId?: string } & TDocStart);

const stateText = (state: unknown, key: string): string | null => {
  const value = (state as Record<string, unknown> | null)?.[key];
  return typeof value === "string" ? value : null;
};

/** 기록에 적힌 「읽는 문서」. 없으면 null. */
export const docsPostOf = (state: unknown): string | null =>
  stateText(state, DOCS_POST_STATE_KEY) || null;

/** 다른 화면에서 이 문서의 편집 화면으로 곧장 열 때 주소와 함께 보낼 기록 */
export const docsComposeState = (postId: string) => ({ [DOCS_COMPOSE_STATE_KEY]: postId });

/** 기록에 적힌 문서 탭 화면 */
export const docsScreenOf = (state: unknown): TDocsScreen => {
  const composing = stateText(state, DOCS_COMPOSE_STATE_KEY);
  if (composing !== null) return { kind: "compose", postId: composing || undefined };
  const postId = docsPostOf(state);
  return postId ? { kind: "view", postId } : { kind: "list" };
};

const keyOf = (screen: TDocsScreen) =>
  screen.kind === "list" ? "list" : `${screen.kind}:${screen.postId ?? ""}`;

type Options = {
  /** 지금 화면 */
  screen: TDocsScreen;
  /** 화면을 바꾼다 */
  show: (screen: TDocsScreen) => void;
  /** 글쓰기 화면을 떠나도 되는지. 고친 것이 있으면 묻고, 남기로 하면 false */
  confirmLeave: () => boolean;
  /** 뒤로 가기로 목록에 돌아왔을 때(목록 새로 읽기 등) */
  onBackToList?: () => void;
};

/**
 * 문서 탭에서 문서를 열거나 쓰기 시작하면 기록을 한 칸 쌓아, 뒤로 가기가 보드 밖이 아니라
 * 문서 목록으로 돌아오게 한다(#2575 #2583). 읽기와 쓰기는 같은 칸을 바꿔 끼우므로 목록 위에 늘 한 칸이다.
 * 활동 탭이 상세 화면을 열 때 기록을 쌓는 것(activityHistory.ts)과 같은 생각이다.
 * 주소는 바꾸지 않고 기록의 state에만 적으므로, 보드 화면과 수업에 끼운 문서 탭에서 똑같이 동작한다.
 */
export const useDocsViewHistory = (options: Options) => {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const recorded = docsScreenOf(location.state);
  const recordedKey = keyOf(recorded);

  // 기록이 바뀐 순간의 화면 상태로 판단한다(효과는 기록이 바뀔 때만 돈다).
  const latest = useRef({ ...options, location, navigate, recorded });
  latest.current = { ...options, location, navigate, recorded };

  // 저장을 기다리는 사이 탭을 떠났으면, 늦은 응답이 문서 탭으로 다시 끌어오지 않게 한다.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const now = latest.current;
    if (recordedKey === keyOf(now.screen)) return;
    if (now.screen.kind === "compose") {
      if (navigationType !== "POP") return;
      if (!now.confirmLeave()) {
        // 뒤로 가기는 이미 일어났으므로, 남기로 하면 쓰던 화면의 칸으로 되돌아간다.
        now.navigate(1);
        return;
      }
    }
    now.show(now.recorded);
    if (now.recorded.kind === "list") now.onBackToList?.();
  }, [recordedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 문서 읽기나 쓰기를 연다: 목록에서 열면 기록을 쌓고, 이미 열려 있었으면 그 칸을 바꿔 끼운다. */
  const open = useCallback((screen: TDocsScreen) => {
    if (!mountedRef.current) return;
    const now = latest.current;
    now.show(screen);
    if (keyOf(screen) === keyOf(now.recorded)) return;
    const {
      [DOCS_POST_STATE_KEY]: _post,
      [DOCS_COMPOSE_STATE_KEY]: _compose,
      ...others
    } = (now.location.state as Record<string, unknown> | null) ?? {};
    const mark =
      screen.kind === "compose"
        ? { [DOCS_COMPOSE_STATE_KEY]: screen.postId ?? "" }
        : screen.kind === "view"
          ? { [DOCS_POST_STATE_KEY]: screen.postId }
          : {};
    const { pathname, search, hash } = now.location;
    now.navigate(`${pathname}${search}${hash}`, {
      replace: now.recorded.kind !== "list",
      state: { ...others, ...mark },
    });
  }, []);

  /** 목록으로 돌아간다: 문서를 열며 쌓은 칸이 있으면 되돌린다. */
  const closeToList = useCallback(() => {
    const now = latest.current;
    now.show({ kind: "list" });
    if (now.recorded.kind !== "list") now.navigate(-1);
  }, []);

  return { open, closeToList };
};
