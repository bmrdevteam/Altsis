import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import SiteView from "components/sitePage/SiteView";
import { siteTitle } from "components/sitePage/sitePage";
import style from "./sharedSite.module.scss";

/** 로그인 없이 화면 전체로 보는 홈페이지. 창의 제목은 문서의 제목이다. */
const SharedPage = ({ html }: { html: string }) => {
  const { t } = useTranslation("editor");
  const title = siteTitle(html) || t("mode.site");
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
  return (
    <main className={style.page}>
      <SiteView html={html} title={title} fill />
    </main>
  );
};

export default SharedPage;
