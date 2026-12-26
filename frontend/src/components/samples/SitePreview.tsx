/** 홈페이지와 웹앱 미리 보기: 큰 화면의 짜임이 보이도록 넓게 그린 뒤 칸에 맞춰 줄인다. 휴대폰처럼 좁은 칸에서는 그대로 그린다. */
import { useEffect, useRef, useState } from "react";
import SiteLiveFrame from "components/sitePage/SiteLiveFrame";
import style from "./samples.module.scss";

const WIDE = 1200;
const NARROW = 560;

const SitePreview = ({ html }: { html: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const scale = width >= NARROW ? Math.min(1, width / WIDE) : 1;
  const size = `${100 / scale}%`;
  return (
    <div ref={box} className={style.screen}>
      {width > 0 && (
        <div style={{ width: size, height: size, transform: `scale(${scale})` }}>
          <SiteLiveFrame html={html} className={style.frame} />
        </div>
      )}
    </div>
  );
};

export default SitePreview;
