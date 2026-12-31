import { RefObject, useEffect, useState } from "react";

/** A4 너비(210mm, 96dpi) */
export const PAPER_WIDTH = 794;
/** 이보다 좁으면 줄이지 않는다. 글이 읽히게 문서가 화면 너비로 다시 흐른다(output.module.scss) */
export const REFLOW_WIDTH = 480;

export const paperZoom = (width: number) => (width >= PAPER_WIDTH || width < REFLOW_WIDTH ? 1 : Math.floor((width / PAPER_WIDTH) * 1000) / 1000);

/** 종이를 담은 칸이 A4보다 좁으면 그만큼 줄여 보인다 */
const usePaperZoom = (ref: RefObject<HTMLElement>): number => {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const frame = ref.current;
    if (!frame || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(([entry]) => setZoom(paperZoom(entry.contentRect.width)));
    watch.observe(frame);
    return () => watch.disconnect();
  }, [ref]);
  return zoom;
};

export default usePaperZoom;
