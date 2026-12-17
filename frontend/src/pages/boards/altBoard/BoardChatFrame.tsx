import {
  CSSProperties,
  ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import style from "./boardChatFrame.module.scss";

/** 이보다 좁으면 채팅을 쓰기 어려우므로 페이지 스크롤을 허용한다. */
const MIN_HEIGHT = 240;
/** 주소창·키보드가 바뀌기 전 첫 그리기에 쓰는 값 (예전 고정 높이) */
const FALLBACK_HEIGHT = "calc(100dvh - 200px)";

const isScrollable = (el: HTMLElement) => {
  const { overflowY } = window.getComputedStyle(el);
  return overflowY === "auto" || overflowY === "scroll";
};

const findScrollParent = (el: HTMLElement): HTMLElement | null => {
  let node = el.parentElement;
  while (node && node !== document.body) {
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
};

/**
 * 채팅 상자가 스크롤 영역 안에 남은 높이를 정확히 채울 높이(px).
 * 남는 칸이 없으면 페이지가 스크롤되지 않아 보드 머리(제목 띠)가 위로 밀려 잘리지 않는다.
 */
export const fillHeight = (args: {
  scrollerTop: number;
  scrollerClientHeight: number;
  scrollerPaddingBottom: number;
  scrollTop: number;
  frameTop: number;
}): number => {
  const offset = args.frameTop - args.scrollerTop + args.scrollTop;
  const available =
    args.scrollerClientHeight - offset - args.scrollerPaddingBottom;
  return Math.max(MIN_HEIGHT, Math.floor(available));
};

type Layout = { height: number; bleedLeft: number; bleedRight: number };

const measure = (frame: HTMLElement): Layout | null => {
  const scroller = findScrollParent(frame);
  if (!scroller) return null;
  const css = window.getComputedStyle(scroller);
  return {
    height: fillHeight({
      scrollerTop: scroller.getBoundingClientRect().top,
      scrollerClientHeight: scroller.clientHeight,
      scrollerPaddingBottom: parseFloat(css.paddingBottom) || 0,
      scrollTop: scroller.scrollTop,
      frameTop: frame.getBoundingClientRect().top,
    }),
    // 휴대폰에서 좌우 끝까지 채우려고 바깥 스크롤 영역의 좌우 여백만큼 넓힌다(CSS가 600px 이하에서만 씀).
    bleedLeft: parseFloat(css.paddingLeft) || 0,
    bleedRight: parseFloat(css.paddingRight) || 0,
  };
};

/**
 * 보드 채팅 탭의 바깥 틀.
 * - 높이: 고정 높이(100dvh - 200px)가 휴대폰의 보드 머리·탭 높이와 맞지 않아 페이지 전체가 스크롤되고,
 *   위로 밀면 제목 띠가 상단 바 밑으로 잘렸다. 남은 칸을 재서 정확히 채운다.
 * - 너비: 휴대폰에서는 페이지 좌우 여백까지 채팅 칸을 넓힌다.
 */
const BoardChatFrame = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const update = () => setLayout(measure(frame));
    update();
    const viewport = window.visualViewport;
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    const scroller = findScrollParent(frame);
    const observer =
      typeof ResizeObserver !== "undefined" && scroller
        ? new ResizeObserver(update)
        : null;
    if (observer && scroller) observer.observe(scroller);
    return () => {
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={style.frame}
      // 보드 페이지가 채팅 탭일 때 머리 띠를 줄이는 데 쓴다 (boards.module.scss)
      data-board-chat-frame
      style={
        {
          height: layout?.height ?? FALLBACK_HEIGHT,
          "--chat-frame-bleed-left": `${layout?.bleedLeft ?? 0}px`,
          "--chat-frame-bleed-right": `${layout?.bleedRight ?? 0}px`,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
};

export default BoardChatFrame;
