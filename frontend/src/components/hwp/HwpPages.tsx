import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import HwpCover from "./HwpCover";
import { hwpBytes, THwpFile } from "./hwpFile";
import { openHwp, paperOf, svgUrl, THwpPages } from "./hwpPages";
import style from "./hwp.module.scss";

/** 이만큼 다가오면 그리고, 벗어나면 버린다(쪽이 많은 파일도 메모리를 다 쓰지 않는다). */
const NEAR = "1200px 0px";

type PageProps = {
  pages: THwpPages;
  at: number;
  /** 화면에서 멀어도 그린다 */
  whole: boolean;
  onDrawn: () => void;
};

const Page = ({ pages, at, whole, onDrawn }: PageProps) => {
  const { t } = useTranslation("editor");
  const host = useRef<HTMLLIElement>(null);
  const [near, setNear] = useState(whole);
  const [url, setUrl] = useState("");
  const [paper, setPaper] = useState(() => paperOf(""));
  const drawn = useRef(onDrawn);
  drawn.current = onDrawn;

  useEffect(() => {
    if (whole || !host.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: NEAR });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [whole]);
  useEffect(() => {
    if (!near) return undefined;
    let live = true;
    let made = "";
    pages
      .draw(at)
      .then((svg) => {
        if (!live) return;
        made = svgUrl(svg);
        setPaper(paperOf(svg));
        setUrl(made);
      })
      .catch((error) => {
        if (!live) return;
        console.warn("HWP_PAGE", error);
        drawn.current();
      });
    return () => {
      live = false;
      setUrl("");
      URL.revokeObjectURL(made);
    };
  }, [near, pages, at]);

  return (
    <li ref={host} style={{ aspectRatio: `${paper.width} / ${paper.height}` }}>
      {/* 여백은 쪽 그림에 들어 있다 */}
      {whole && at === 0 && url && <style>{`@page { size: ${paper.width}px ${paper.height}px; margin: 0; }`}</style>}
      {url && <img src={url} alt={t("hwp.page", { at: at + 1, count: pages.count })} onLoad={onDrawn} onError={onDrawn} />}
    </li>
  );
};

type Props = {
  file: THwpFile;
  /** 모든 쪽을 인쇄할 준비가 끝났다 */
  onReady?: () => void;
};

/** 한글 문서를 읽는 칸: 쪽을 모양 그대로 위에서 아래로 늘어놓는다 */
const HwpPages = ({ file, onReady }: Props) => {
  const [pages, setPages] = useState<THwpPages | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const drawn = useRef(new Set<number>());

  useEffect(() => {
    let live = true;
    let opened: THwpPages | undefined;
    drawn.current.clear();
    setPages(null);
    hwpBytes(file)
      .then(openHwp)
      .then((next) => {
        opened = next;
        if (live) setPages(next);
        else next.close();
      })
      .catch((error) => {
        console.warn("HWP_OPEN", error);
        if (live) setPages("failed");
      });
    return () => {
      live = false;
      opened?.close();
    };
  }, [file, attempt]);

  if (!pages || pages === "failed") return <HwpCover failed={pages === "failed"} onRetry={() => setAttempt((n) => n + 1)} />;
  return (
    <ol className={style.pages}>
      {Array.from({ length: pages.count }, (_, at) => (
        <Page
          key={at}
          pages={pages}
          at={at}
          whole={!!onReady}
          onDrawn={() => {
            if (drawn.current.has(at)) return;
            drawn.current.add(at);
            if (drawn.current.size === pages.count) onReady?.();
          }}
        />
      ))}
    </ol>
  );
};

export default HwpPages;
