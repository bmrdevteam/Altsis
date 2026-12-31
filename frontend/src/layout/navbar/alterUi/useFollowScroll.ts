/**
 * 대화가 길어질 때 맨 아래를 따라 내려간다. 위로 올려 읽는 사람은 끌어내리지 않는다.
 * 맨 아래로 돌아오거나, 스스로 무엇을 보내거나 열면 다시 따라간다.
 */
import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from "react";

/** 맨 아래에서 이만큼 안이면 아래를 보고 있는 것으로 본다. */
const NEAR_PX = 60;

const below = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight;

type Params = {
  endRef: RefObject<HTMLElement>;
  /** 켜져 있으면 부드럽게 움직이지 않고 바로 맨 아래로 간다(다른 대화를 열었을 때). */
  jumpRef: MutableRefObject<boolean>;
  /** 바뀌면 따라 내려갈 것들 */
  count: number;
  steps: number;
  working: boolean;
  /** 마지막 말이 내 말인가 */
  own: boolean;
  /** 연 설정 카드(없으면 "") */
  card: string;
};

export const useFollowScroll = ({ endRef, jumpRef, count, steps, working, own, card }: Params) => {
  const box = useRef<HTMLElement | null>(null);
  const away = useRef(false);
  const top = useRef(0);
  const seen = useRef({ count, card });

  const onScroll = useCallback(() => {
    const el = box.current;
    if (!el) return;
    if (below(el) <= NEAR_PX) away.current = false;
    else if (el.scrollTop < top.current) away.current = true; // 내려가는 중(부드러운 이동)에는 아직 멀어도 떠난 것이 아니다
    top.current = el.scrollTop;
  }, []);

  /** 대화 상자의 ref */
  const scrollerRef = useCallback(
    (el: HTMLElement | null) => {
      box.current?.removeEventListener("scroll", onScroll);
      box.current = el;
      away.current = false;
      top.current = 0;
      el?.addEventListener("scroll", onScroll, { passive: true });
    },
    [onScroll]
  );

  /** 글이 자랄 때마다 부른다. */
  const follow = useCallback(() => {
    const el = box.current;
    if (el && !away.current) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    const jump = jumpRef.current;
    jumpRef.current = false;
    const mine = (own && count > seen.current.count) || (!!card && card !== seen.current.card);
    seen.current = { count, card };
    if (jump || mine) away.current = false;
    if (!away.current) endRef.current?.scrollIntoView({ behavior: jump ? "auto" : "smooth" });
  }, [endRef, jumpRef, count, steps, working, own, card]);

  return { scrollerRef, follow };
};
