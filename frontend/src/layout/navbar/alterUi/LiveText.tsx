import { useEffect, useMemo, useRef, useState } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import normalizeAlterMarkdown from "utils/normalizeAlterMarkdown";
import { AlterMarkdown } from "./AlterAssistantBody";
import { cutForDrawing } from "./liveCut";
import { liveInk } from "./liveInk";
import style from "./Live.module.scss";

/** 다시 그리는 간격. 긴 글은 그리는 데 걸린 시간만큼 더 쉰다. */
const DRAW_MS = 50;
/** 「동작 줄이기」이면 낱말을 흘리지 않고 이 간격으로 온 만큼 보인다. */
const CALM_MS = 400;
/** 한 낱말이 번지는 시간(Live.module.scss의 ink) */
const INK_MS = 450;
/** 1초에 적어도 이만큼은 보인다(글자). 밀린 글이 많으면 그만큼 빨라진다. */
const MIN_SPEED = 45;

/** 다 온 답을 펼치는 시간: 글이 길어도 1초를 넘지 않는다. */
export const revealMs = (chars: number) => Math.min(900, 150 + chars * 1.2);

type Props = {
  /** 지금까지 받은 글 */
  text: string;
  /** 처음부터 보일 글자 수 */
  from?: number;
  /** 글이 더 온다. 아니면 다 온 답이고, revealMs 안에 펼친 뒤 onEnd를 부른다. */
  live?: boolean;
  /** 끝에 별을 단다 */
  star?: boolean;
  /** 그린 뒤. 그린 글자 수를 알린다. */
  onDraw?: (count: number) => void;
  onEnd?: () => void;
};

/** 낱말이 이어 나오는 답 글. 받는 빠르기가 들쭉날쭉해도 고르게 보인다. */
const LiveText = ({ text, from = 0, live = false, star = false, onDraw, onEnd }: Props) => {
  const calm = usePrefersReducedMotion();
  const [count, setCount] = useState(Math.min(from, text.length));
  const started = useRef({ at: Date.now(), count });
  const words = useRef(0);
  /** 아직 번지는 중일 수 있는 그림들과, 번지기가 끝난 낱말 수 */
  const drawings = useRef<{ words: number; at: number }[]>([]);
  const settled = useRef(count ? Infinity : 0);
  const cost = useRef(0);
  const lastTick = useRef(0);
  const told = useRef({ onDraw, onEnd });
  told.current = { onDraw, onEnd };

  const renderAt = Date.now();
  const body = useMemo(() => normalizeAlterMarkdown(cutForDrawing(text, count, !live)), [text, count, live]);
  const ink = useMemo(() => [liveInk({ still: () => settled.current, onCount: (n) => (words.current = n), ink: style.ink, tail: star ? style.tail : undefined })], [star]);

  useEffect(() => {
    const now = Date.now();
    cost.current = now - renderAt;
    if (settled.current === Infinity) settled.current = words.current; // 처음부터 보인 낱말
    drawings.current.push({ words: words.current, at: now });
    while (drawings.current.length && drawings.current[0].at <= now - INK_MS) settled.current = drawings.current.shift()!.words;
    told.current.onDraw?.(count);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 그린 글이 바뀔 때만 센다
  }, [body, count]);

  useEffect(() => {
    if (count >= text.length) {
      lastTick.current = 0;
      if (!live) told.current.onEnd?.();
      return;
    }
    // 글이 그리는 간격보다 자주 와도 다음 그림을 미루지 않는다.
    const since = lastTick.current || Date.now();
    lastTick.current = since;
    const wait = since + Math.max(calm ? CALM_MS : DRAW_MS, cost.current * 3) - Date.now();
    const timer = window.setTimeout(() => {
      const now = Date.now();
      lastTick.current = now;
      setCount((prev) => {
        if (calm) return text.length;
        if (live) return Math.min(text.length, prev + Math.ceil(((now - since) / 1000) * Math.max(MIN_SPEED, (text.length - prev) * 2.4)));
        const { at, count: first } = started.current;
        return Math.min(text.length, Math.ceil(first + ((text.length - first) * (now - at)) / revealMs(text.length - first)));
      });
    }, Math.max(0, wait));
    return () => window.clearTimeout(timer);
  }, [count, text, live, calm]);

  return (
    <div className={calm ? undefined : style.inking} aria-busy={live || count < text.length}>
      <AlterMarkdown content={body} rehypeExtra={ink} />
    </div>
  );
};

export default LiveText;
