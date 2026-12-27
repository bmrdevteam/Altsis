import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import { frameSite } from "./sitePage";
import SiteLiveFrame from "./SiteLiveFrame";
import { isLiveSite, LIVE_SANDBOX, PRINT_MESSAGE } from "./siteLive";
import style from "./sitePage.module.scss";

/** 문서 안에서 열지 않고 새 창으로 여는 주소 */
const OUTSIDE = /^(?:https?|mailto|tel):/i;

const followLink = (event: MouseEvent) => {
  const anchor = (event.target as Element | null)?.closest?.("a");
  if (!anchor) return;
  event.preventDefault();
  const href = anchor.getAttribute("href") || "";
  if (href.length > 1 && href.startsWith("#")) anchor.ownerDocument.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
  else if (OUTSIDE.test(href)) window.open(href, "_blank", "noopener");
};

/** 홈페이지 문서만 인쇄한다. 앱의 인쇄(printArea)는 칸을 옮겨 놓고 하는데, iframe은 옮기면 처음부터 다시 열린다. */
export const printSite = (root: HTMLElement | null) => {
  const box = root?.querySelector("iframe");
  box?.contentWindow?.focus();
  // 떼어 놓은 문서에는 부탁만 할 수 있다
  if (box?.getAttribute("sandbox") === LIVE_SANDBOX) box.contentWindow?.postMessage(PRINT_MESSAGE, "*");
  else box?.contentWindow?.print();
};

type TSiteView = { html: string; fill?: boolean; /** 문서가 다 열렸다 */ onReady?: () => void };

/**
 * 홈페이지를 읽는 칸. 스크립트가 없으면 내용만큼 길어지고, 있으면 화면 높이의 칸에서 돈다 —
 * 화면에 맞추는 것(100vh·붙는 머리·보일 때 나타나는 칸)은 높이가 정해진 창에서만 제대로 움직인다.
 * fill이면 스크립트가 없어도 길어지지 않는다. 높이가 정해진 칸(화면 가득 연 파일)을 채우고 문서가 그 안에서 스크롤된다.
 */
const SiteView = ({ html, fill = false, onReady }: TSiteView) =>
  isLiveSite(html) ? <SiteLiveFrame html={html} className={style.live} onLoad={onReady} /> : <SiteStill html={html} fill={fill} onReady={onReady} />;

const SiteStill = ({ html, fill, onReady }: TSiteView) => {
  const { t } = useTranslation("editor");
  const frame = useRef<HTMLIFrameElement>(null);
  const source = useMemo(() => frameSite(html), [html]);

  /** 창 높이에 맞춰 늘어나는 문서(100vh)가 끝없이 길어지지 않게, 늘 같은 높이에서 다시 잰다 */
  const fit = () => {
    const box = frame.current;
    const root = box?.contentDocument?.documentElement;
    if (fill || !box || !root) return;
    // 재는 동안 생긴 세로 막대가 폭을 줄여, 잰 높이가 실제보다 짧아지지 않게 한다
    root.style.overflow = "auto hidden";
    box.style.height = "";
    box.style.height = `${Math.ceil(root.getBoundingClientRect().height)}px`;
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;

  useEffect(() => {
    const box = frame.current;
    if (!box) return undefined;
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      fitRef.current();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <iframe
      ref={frame}
      className={style.view}
      title={t("mode.site")}
      sandbox={SITE_SANDBOX}
      srcDoc={source}
      onLoad={() => {
        frame.current?.contentDocument?.addEventListener("click", followLink);
        fit();
        onReady?.();
        // 글꼴이 늦게 바뀌면 줄 수가 달라진다
        frame.current?.contentDocument?.fonts?.ready.then(() => fitRef.current());
      }}
    />
  );
};

export default SiteView;
