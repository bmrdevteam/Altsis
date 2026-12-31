/**
 * 일하는 화면이 따로 있는 부탁(「수업 개설」)에 서버가 「그 화면에서 이 스킬로」라고 답하면 화면을 옮기고, 도착하면 그 스킬을 켠다
 * (서버 routes/alterTurnSkill.js openScreenTurn). 쓰던 글이 있으면 옮기지 않고 알린다(hold). 사용자가 답의 바로가기로 옮겨 가면 그때 켠다.
 */
import { useEffect, useRef } from "react";
import { hasUnsavedWork } from "hooks/useLeaveGuard";
import type { ChatMessage, TOpenScreen } from "./chatMessage";

type Props = {
  last?: ChatMessage;
  isWorking: boolean;
  /** 지금 화면이 등록한 종류 */
  pageType?: string;
  /** 화면을 옮긴다 */
  go: (path: string) => void;
  /** 쓰던 글이 있어 옮기지 않았다 */
  hold: (messageId: string) => void;
  /** 도착한 화면에서 스킬을 켠다 */
  arrive: (open: TOpenScreen) => void;
};

/** 옮길 곳. 방금 받은 답(id 「a-」)만 본다: 다시 연 대화의 옛 답이 화면을 옮기면 안 된다. */
export const openNow = (last?: ChatMessage): TOpenScreen | null =>
  last?.role === "assistant" && String(last.id || "").startsWith("a-") && last.open?.path?.startsWith("/") && !last.open.path.startsWith("//") ? last.open : null;

/** 옮기지 않은 답에 보일 글. 가는 길을 적은 답은 알림 아래에 남긴다. 스킬을 켜려던 답(「열었습니다」)은 알림만 보인다. */
export const heldText = (held: string, open: TOpenScreen | null | undefined, content: string) => (open && !open.skill && content ? `${held}\n\n${content}` : held);

const useOpenScreen = ({ last, isWorking, pageType, go, hold, arrive }: Props) => {
  const went = useRef("");
  const arrived = useRef("");
  useEffect(() => {
    const open = isWorking ? null : openNow(last);
    if (!last || !open) return;
    if (pageType === open.pageType) {
      if (arrived.current === last.id) return;
      went.current = arrived.current = last.id;
      arrive(open);
      return;
    }
    if (went.current === last.id) return;
    went.current = last.id;
    if (hasUnsavedWork()) hold(String(last.id));
    else go(open.path);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 답이 왔을 때와 화면이 바뀌었을 때만
  }, [last, isWorking, pageType]);
};

export default useOpenScreen;
