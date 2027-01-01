import {
  CSSProperties,
  MutableRefObject,
  ReactNode,
  RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { floatingPlace, layerAbove } from "./floatingPlace";

type Props = {
  /** 펼친 목록이 붙을 칸(누르는 칸) */
  anchorRef: RefObject<HTMLElement>;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  role?: string;
  id?: string;
  /** 바깥 누름 판정에 쓰도록 펼친 목록 요소를 돌려준다 */
  panelRef?: MutableRefObject<HTMLDivElement | null>;
  gap?: number;
  minWidth?: number;
  maxWidth?: number;
  /** 누른 칸보다 긴 글이 있으면 그 글이 다 보이게 넓힌다 */
  fitContent?: boolean;
  /** 목록 높이 상한(px). 화면에 남은 자리가 더 작으면 그만큼 */
  maxHeight?: number;
  /** 아래도 위도 모자라면 누른 칸을 덮어서라도 다 보인다(메뉴). 칸에 글을 치며 고르는 목록에는 쓰지 않는다 */
  overlap?: boolean;
};

/**
 * 펼친 목록을 문서 맨 위(body)에 띄워 칸 바로 아래(자리가 없으면 위)에 붙인다.
 * 목록이 칸이 든 상자 안에서 펼쳐지면, 그 상자가 넘침을 가리는 순간(둥근 카드·표·스크롤 영역) 목록이 잘린다(#2531).
 * 상자마다 넘침을 풀지 않고 목록 쪽을 상자 밖으로 꺼내, 어느 상자에 넣어도 잘리지 않게 한다.
 */
const FloatingPanel = ({
  anchorRef,
  children,
  className,
  style,
  role,
  id,
  panelRef,
  gap = 4,
  minWidth,
  maxWidth,
  maxHeight,
  overlap,
  fitContent,
}: Props) => {
  const ownRef = useRef<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<CSSProperties & { up?: boolean }>({
    visibility: "hidden",
  });

  useLayoutEffect(() => {
    const update = () => {
      const anchor = anchorRef.current;
      const panel = ownRef.current;
      if (!anchor || !panel) return;
      const next = floatingPlace(
        anchor.getBoundingClientRect(),
        panel.scrollHeight + panel.offsetHeight - panel.clientHeight, // 테두리까지
        { width: window.innerWidth, height: window.innerHeight },
        { gap, minWidth: fitContent ? Math.max(minWidth ?? 0, panel.scrollWidth + panel.offsetWidth - panel.clientWidth) : minWidth, maxWidth, maxHeight, overlap },
      );
      setPlace({ ...next, zIndex: layerAbove(anchor) });
    };
    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [anchorRef, gap, minWidth, maxWidth, maxHeight, overlap, fitContent]);

  const { up, ...placeStyle } = place;
  return createPortal(
    <div
      ref={(el) => {
        ownRef.current = el;
        if (panelRef) panelRef.current = el;
      }}
      className={className}
      role={role}
      id={id}
      data-up={up ? "true" : undefined}
      style={{ ...style, ...placeStyle, position: "fixed" }}
    >
      {children}
    </div>,
    document.body,
  );
};

export default FloatingPanel;
