import { useEffect, useRef, useState } from "react";
import { openPdf, TPdfDocument } from "./pdfLib";
import style from "./pdf.module.scss";

/** 이만큼 다가오면 그리고, 벗어나면 버린다(쪽이 많은 책도 메모리를 다 쓰지 않는다). */
const NEAR = "1200px 0px";
/** 휴대폰에서 손가락으로 키워 보아도 흐리지 않을 너비 */
const MIN_PIXELS = 1400;

type TPaper = { width: number; height: number };

const Page = ({ pdf, at, paper, label }: { pdf: TPdfDocument; at: number; paper: TPaper; label: string }) => {
  const host = useRef<HTMLLIElement>(null);
  const [near, setNear] = useState(false);
  const [size, setSize] = useState(paper);

  useEffect(() => {
    if (!host.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: NEAR });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const box = host.current;
    if (!near || !box) return undefined;
    let drawing: { promise: Promise<void>; cancel: () => void } | undefined;
    let live = true;
    const canvas = document.createElement("canvas");
    pdf
      .getPage(at)
      .then((page) => {
        if (!live) return undefined;
        const own = page.getViewport({ scale: 1 });
        setSize({ width: own.width, height: own.height });
        const viewport = page.getViewport({ scale: Math.max(MIN_PIXELS, box.clientWidth * (window.devicePixelRatio || 1)) / own.width });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        drawing = page.render({ canvasContext: canvas.getContext("2d"), viewport });
        return drawing.promise;
      })
      .then(() => live && box.replaceChildren(canvas))
      .catch((error) => live && console.warn("PDF_PAGE", error));
    return () => {
      live = false;
      drawing?.cancel();
      // 사파리는 크기를 지워야 그림의 메모리를 바로 돌려준다
      canvas.width = 0;
      box.replaceChildren();
    };
  }, [near, pdf, at]);

  return <li ref={host} role="img" aria-label={label} style={{ aspectRatio: `${size.width} / ${size.height}` }} />;
};

type Props = {
  href: string;
  /** 쪽마다 읽어 줄 이름 */
  pageLabel: (at: number, count: number) => string;
  onFail: () => void;
};

/** PDF를 읽는 칸: 쪽을 위에서 아래로 늘어놓는다. 브라우저에 PDF 보기가 없어도(휴대폰, 앱 안의 창) 열린다 */
const PdfPages = ({ href, pageLabel, onFail }: Props) => {
  const [opened, setOpened] = useState<{ pdf: TPdfDocument; paper: TPaper }>();
  const failed = useRef(onFail);
  failed.current = onFail;

  useEffect(() => {
    let live = true;
    let close = () => {};
    const read = async () => {
      const answer = await fetch(href);
      if (!answer.ok) throw new Error(String(answer.status));
      const task = await openPdf(await answer.arrayBuffer());
      close = () => void task.destroy().catch(() => undefined);
      if (!live) return close();
      const pdf = await task.promise;
      const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (live) setOpened({ pdf, paper: { width, height } });
      return undefined;
    };
    setOpened(undefined);
    read().catch((error) => {
      if (!live) return;
      console.warn("PDF_OPEN", error);
      failed.current();
    });
    return () => {
      live = false;
      close();
    };
  }, [href]);

  if (!opened) return null;
  const { pdf, paper } = opened;
  return (
    <ol className={`${style.pages} ${paper.width > paper.height ? style.wide : ""}`}>
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <Page key={index} pdf={pdf} at={index + 1} paper={paper} label={pageLabel(index + 1, pdf.numPages)} />
      ))}
    </ol>
  );
};

export default PdfPages;
