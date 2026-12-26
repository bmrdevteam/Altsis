/** 고치고 있는 홈페이지의 첫머리에 스타일을 입혀 본 작은 그림. 목록에서 보일 때 그린다. */
import { useEffect, useMemo, useRef, useState } from "react";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import { dressSite, TSiteLook } from "components/sitePage/siteLook";
import { frameSite } from "components/sitePage/sitePage";
import style from "./lookPanel.module.scss";

/** 첫머리부터 이만큼의 칸만 그린다 */
const SECTIONS = 3;

/** 작은 그림에 보일 만큼만 남긴 글 */
export const topOf = (html: string): string => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  Array.from(doc.querySelectorAll("body > section"))
    .slice(SECTIONS)
    .forEach((section) => section.remove());
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
};

const LookThumb = ({ html, look }: { html: string; look: () => TSiteLook }) => {
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current || seen) return undefined;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setSeen(true), {
      rootMargin: "120px",
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [seen]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const page = useMemo(() => (seen ? frameSite(dressSite(html, look())) : null), [seen, html]);
  return (
    <span ref={box} className={style.thumb}>
      {page && <iframe title="" tabIndex={-1} sandbox={SITE_SANDBOX} srcDoc={page} />}
    </span>
  );
};

export default LookThumb;
