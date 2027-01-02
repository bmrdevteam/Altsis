/** 템플릿의 완성된 모습을 칸의 너비에 맞게 줄여 그린다. 사진이 아니라 앱이 그린 것이라 템플릿을 고치면 함께 바뀐다 */
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { PAPER_WIDTH } from "pages/boards/altBoard/output/usePaperZoom";
import { TScene } from "components/template/page/scenes";
import page from "components/template/page/page.module.scss";
import style from "./templates.module.scss";

/** 화면에서 이만큼 떨어지면 지운다. 긴 목록을 다 그려 두면 휴대폰이 버거워한다 */
const NEAR = "500px";

/** 결재와 도장이 있는 서류는 제 종이(A4)가 있다 */
export const SheetBody = ({ scene }: { scene: TScene }) => (scene.key === "document" ? <>{scene.body()}</> : <div className={`${page.page} ${style.plainPage}`}>{scene.body()}</div>);

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return { ref, scale: width / PAPER_WIDTH };
};

/** 크게 본다. 넓은 화면에서도 A4보다 키우지 않는다 */
export const Sheet = ({ children }: { children: ReactNode }) => {
  const { ref, scale } = useWidth();
  return (
    <div ref={ref} className={style.sheet}>
      {scale > 0 && <div style={{ zoom: Math.min(1, scale) } as CSSProperties}>{children}</div>}
    </div>
  );
};

/** 작은 그림. 화면 가까이 왔을 때만 그린다 */
export const SheetThumb = ({ draw }: { draw: () => ReactNode }) => {
  const { ref, scale } = useWidth();
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return undefined;
    ref.current.setAttribute("inert", "");
    const watch = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: NEAR });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return (
    <div ref={ref} className={style.thumb} aria-hidden>
      {near && scale > 0 && <div style={{ width: PAPER_WIDTH, transform: `scale(${scale})` }}>{draw()}</div>}
    </div>
  );
};
