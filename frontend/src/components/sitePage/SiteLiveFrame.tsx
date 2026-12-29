import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { LIVE_SANDBOX, liveSite, SITE_GO } from "./siteLive";

type Props = { html: string; className: string; title?: string; onLoad?: () => void; onGo?: (href: string) => void };

/** 홈페이지를 스크립트까지 돌려 보는 칸. 앱과 떼어 놓은 iframe이라 앱은 안의 문서를 만지지 못한다(siteLive.ts). */
const SiteLiveFrame = ({ html, className, title, onLoad, onGo }: Props) => {
  const { t } = useTranslation("editor");
  const frame = useRef<HTMLIFrameElement>(null);
  const source = useMemo(() => liveSite(html), [html]);

  useEffect(() => {
    if (!onGo) return undefined;
    const listen = ({ source: from, data }: MessageEvent) => {
      if (from && from === frame.current?.contentWindow && typeof data?.[SITE_GO] === "string") onGo(data[SITE_GO]);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onGo]);

  return <iframe ref={frame} className={className} title={title || t("mode.site")} sandbox={LIVE_SANDBOX} srcDoc={source} onLoad={onLoad} />;
};

export default SiteLiveFrame;
