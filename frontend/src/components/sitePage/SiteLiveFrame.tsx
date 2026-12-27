import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { LIVE_SANDBOX, liveSite } from "./siteLive";

type Props = { html: string; className: string; title?: string; onLoad?: () => void };

/** 홈페이지를 스크립트까지 돌려 보는 칸. 앱과 떼어 놓은 iframe이라 앱은 안의 문서를 만지지 못한다(siteLive.ts). */
const SiteLiveFrame = ({ html, className, title, onLoad }: Props) => {
  const { t } = useTranslation("editor");
  const source = useMemo(() => liveSite(html), [html]);
  return <iframe className={className} title={title || t("mode.site")} sandbox={LIVE_SANDBOX} srcDoc={source} onLoad={onLoad} />;
};

export default SiteLiveFrame;
