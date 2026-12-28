import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { SOURCES } from "components/editorModes/sources";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import SharedPage from "./SharedPage";
import { useHidden } from "./useHeadTag";
import style from "./sharedSite.module.scss";

/** 긴 공유 링크로 여는 홈페이지 */
const SharedSite = () => {
  const { token = "" } = useParams<{ token: string }>();
  const { t } = useTranslation("editor");
  const { RSharedSite } = useSourceFileAPI();
  const [html, setHtml] = useState<string>();
  const [failed, setFailed] = useState(false);
  useHidden(true);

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

  if (failed) {
    return (
      <p className={style.notice} role="alert">
        {t("share.closed")}
      </p>
    );
  }
  return html === undefined ? null : <SharedPage html={html} />;
};

export default SharedSite;
