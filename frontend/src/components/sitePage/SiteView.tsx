import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import { frameSite } from "./sitePage";
import { pageOf, turnPage } from "./sitePages";
import SiteLiveFrame from "./SiteLiveFrame";
import { isLiveSite, LIVE_SANDBOX, PRINT_MESSAGE } from "./siteLive";
import style from "./sitePage.module.scss";

/** 문서 안에서 열지 않고 새 창으로 여는 주소 */
const OUTSIDE = /^(?:https?|mailto|tel):/i;
/** 앱의 주소. 여는 것은 받는 화면(onGo)이 정한다 */
const INSIDE = /^\/[^/]/;

/** 문서 안의 링크는 그 자리로, 다른 쪽이면 그 쪽을 펼쳐서 간다. 바깥 링크는 새 창으로. */
const followLink = (event: MouseEvent, onTurn: () => void, onGo?: (href: string) => void) => {
  const anchor = (event.target as Element | null)?.closest?.("a");
  if (!anchor) return;
  event.preventDefault();
  const href = anchor.getAttribute("href") || "";
  if (href.length > 1 && href.startsWith("#")) {
    const target = anchor.ownerDocument.getElementById(decodeURIComponent(href.slice(1)));
    const page = pageOf(target);
    if (page) {
      turnPage(page.ownerDocument, page.id);
      onTurn();
    }
    if (target !== page) target?.scrollIntoView();
  } else if (OUTSIDE.test(href)) window.open(href, "_blank", "noopener");
  else if (INSIDE.test(href)) onGo?.(href);
};

/** 홈페이지 문서만 인쇄한다. 앱의 인쇄(printArea)는 칸을 옮겨 놓고 하는데, iframe은 옮기면 처음부터 다시 열린다. */
export const printSite = (root: HTMLElement | null) => {
  const box = root?.querySelector("iframe");
  box?.contentWindow?.focus();
  // 떼어 놓은 문서에는 부탁만 할 수 있다
  if (box?.getAttribute("sandbox") === LIVE_SANDBOX) box.contentWindow?.postMessage(PRINT_MESSAGE, "*");
  else box?.contentWindow?.print();
};

type TSiteView = { html: string; /** 화면 낭독기가 읽는 이름 */ title?: string; fill?: boolean; /** 문서가 다 열렸다 */ onReady?: () => void; /** 문서 안에서 앱의 주소(/로 시작)를 눌렀다. 없으면 열지 않는다 */ onGo?: (href: string) => void };

/**
 * 홈페이지를 읽는 칸. 스크립트가 없으면 내용만큼 길어지고, 있으면 화면 높이의 칸에서 돈다 —
 * 화면에 맞추는 것(100vh·붙는 머리·보일 때 나타나는 칸)은 높이가 정해진 창에서만 제대로 움직인다.
 * fill이면 스크립트가 없어도 길어지지 않는다. 높이가 정해진 칸(화면 가득 연 파일)을 채우고 문서가 그 안에서 스크롤된다.
 */
const SiteView = ({ html, title, fill = false, onReady, onGo }: TSiteView) =>
  isLiveSite(html) ? <SiteLiveFrame html={html} title={title} className={style.live} onLoad={onReady} onGo={onGo} /> : <SiteStill html={html} title={title} fill={fill} onReady={onReady} onGo={onGo} />;

const SiteStill = ({ html, title, fill, onReady, onGo }: TSiteView) => {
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
  /** 쪽이 넘어가면 길이를 다시 재고 그 쪽의 맨 위를 보인다 */
  const turned = () => {
    fit();
    const box = frame.current;
    box?.contentWindow?.scrollTo(0, 0);
    if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView();
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const goRef = useRef(onGo);
  goRef.current = onGo;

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
      title={title || t("mode.site")}
      sandbox={SITE_SANDBOX}
      srcDoc={source}
      allowFullScreen
      onLoad={() => {
        frame.current?.contentDocument?.addEventListener("click", (event) => followLink(event, turned, (href) => goRef.current?.(href)));
        fit();
        onReady?.();
        // 글꼴이 늦게 바뀌면 줄 수가 달라진다
        frame.current?.contentDocument?.fonts?.ready.then(() => fitRef.current());
      }}
    />
  );
};

export default SiteView;
