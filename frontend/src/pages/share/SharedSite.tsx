import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { SOURCES } from "components/editorModes/sources";
import SiteLiveFrame from "components/sitePage/SiteLiveFrame";
import { siteTitle } from "components/sitePage/sitePage";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import style from "./sharedSite.module.scss";

/** 공유 링크로 여는 홈페이지. 로그인 없이 화면 전체로 보고, 앱과 떼어 놓은 틀에서 그린다. */
const SharedSite = () => {
  const { token = "" } = useParams<{ token: string }>();
  const { t } = useTranslation("editor");
  const { RSharedSite } = useSourceFileAPI();
  const [html, setHtml] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let left = false;
    RSharedSite(token)
      .then(SOURCES.site.fromBytes)
      .then((read) => !left && setHtml(read))
      .catch(() => !left && setFailed(true));
    return () => {
      left = true;
    };
  }, [token, RSharedSite]);

  // 주소를 받은 사람만 보게, 검색에는 나오지 않게 한다
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  const title = html === undefined ? "" : siteTitle(html) || t("mode.site");
  useEffect(() => {
    if (!title) return undefined;
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);

  if (failed) {
    return (
      <p className={style.notice} role="alert">
        {t("share.closed")}
      </p>
    );
  }
  return html === undefined ? null : <SiteLiveFrame html={html} title={title} className={style.page} />;
};

export default SharedSite;
