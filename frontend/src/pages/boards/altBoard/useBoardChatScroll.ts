import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { TChatMessage } from "types/chat";
import { boardChatMessageDomId } from "./boardChatWorkspace";
import style from "./boardChatWorkspace.module.scss";

type Options = {
  areaRef: RefObject<HTMLDivElement>;
  endRef: RefObject<HTMLDivElement>;
  messages: TChatMessage[];
  myObjectId?: string;
  /** 방을 처음 열 때 이 메시지(안 읽은 첫 메시지)로 옮겨 간다 */
  firstUnreadId: string | null;
  /** 방이 바뀌면 처음 연 것으로 다시 본다 */
  resetKey: string;
};

const NEAR_BOTTOM_PX = 120;

/**
 * 보드 채팅 스크롤: 처음엔 안 읽은 곳(없으면 맨 아래)으로,
 * 위를 읽는 중에 새 메시지가 오면 끌어내리지 않고 "새 메시지" 수를 센다.
 */
export function useBoardChatScroll({
  areaRef,
  endRef,
  messages,
  myObjectId,
  firstUnreadId,
  resetKey,
}: Options) {
  const [newBelow, setNewBelow] = useState(0);
  const nearBottomRef = useRef(true);
  const initialRef = useRef(true);
  const lastIdRef = useRef<string | null>(null);

  useEffect(() => {
    initialRef.current = true;
    lastIdRef.current = null;
    nearBottomRef.current = true;
    setNewBelow(0);
  }, [resetKey]);

  const scrollToEnd = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      endRef.current?.scrollIntoView({ behavior });
    },
    [endRef]
  );

  const measureBottom = useCallback(() => {
    const area = areaRef.current;
    if (area) nearBottomRef.current = area.scrollHeight - area.scrollTop - area.clientHeight < NEAR_BOTTOM_PX;
  }, [areaRef]);

  // 공지 띠·찾기 칸·수정 줄·휴대폰 자판이 생겨 보이는 높이가 줄면 맨 아래 글이 입력 칸 밑으로 들어간다. 맨 아래를 보던 중이면 맨 아래를 지킨다.
  // 상자는 대화를 다 불러온 뒤에야 생기므로, 그려질 때마다 지금 상자가 무엇인지 보고 바뀌면 새로 지켜본다.
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ref는 바뀌어도 알려 주지 않는다. 같은 상자면 다시 그리지 않는다
  useEffect(() => setArea(areaRef.current));
  useEffect(() => {
    if (!area) return undefined;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) area.scrollTop = area.scrollHeight;
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [area]);

  const last = messages[messages.length - 1];
  const lastId = last?._id ?? null;
  useEffect(() => {
    if (!lastId || lastId === lastIdRef.current) return; // 이전 메시지를 앞에 붙일 때는 그대로
    lastIdRef.current = lastId;
    if (initialRef.current) {
      initialRef.current = false;
      const unreadEl = firstUnreadId
        ? document.getElementById(boardChatMessageDomId(firstUnreadId))
        : null;
      if (unreadEl) {
        unreadEl.scrollIntoView({ block: "center" });
        measureBottom(); // 움직일 것이 없으면 스크롤 이벤트가 오지 않는다
      } else scrollToEnd("auto");
      return;
    }
    if (last?.sender === myObjectId || nearBottomRef.current) {
      scrollToEnd();
      setNewBelow(0);
    } else {
      setNewBelow((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 마지막 메시지가 바뀔 때만
  }, [lastId]);

  /** 스크롤할 때 부른다. 맨 위에 닿았으면 true (이전 메시지 더 불러오기) */
  const handleScroll = () => {
    const area = areaRef.current;
    if (!area) return false;
    measureBottom();
    if (nearBottomRef.current) setNewBelow(0);
    return area.scrollTop === 0;
  };

  const jumpToLatest = () => {
    scrollToEnd();
    setNewBelow(0);
  };

  /** 그 메시지로 옮겨 가 잠깐 강조한다. 화면에 없으면 false */
  const flashMessage = (messageId: string) => {
    const el = document.getElementById(boardChatMessageDomId(messageId));
    if (!el) return false;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove(style.jump_flash);
    void el.offsetWidth; // 같은 메시지를 다시 골라도 애니메이션이 다시 돈다
    el.classList.add(style.jump_flash);
    window.setTimeout(() => el.classList.remove(style.jump_flash), 1700);
    return true;
  };

  return { newBelow, handleScroll, jumpToLatest, flashMessage };
}
