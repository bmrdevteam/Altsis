import i18n from "i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import SiteView from "components/sitePage/SiteView";
import BookReader, { useOpenBook } from "./BookReader";
import { innerHref } from "./altsisPath";
import { readFrontSite, TFrontSlot } from "./frontSite";
import { NEWS } from "./news.generated";
import { latestNews, newsIn } from "./newsList";
import { fillNews } from "./siteNews";
import shell from "./altsis.module.scss";

/** 첫 페이지에 넣을 새 소식의 수 */
const NEWS_COUNT = 5;

/**
 * 첫 페이지와 도입. 홈페이지 문서 한 장이라 홈페이지 편집기로 고칠 수 있다: 소유자가 고른 홈페이지가 있으면 그것을, 없으면 앱에 든 것을 보인다.
 * 문서는 앱과 떼어 놓은 iframe에서 돌고, 안의 링크는 앱에 부탁해 연다(정해 둔 자리만).
 */
const FrontPage = ({ base, slot }: { base: string; slot: TFrontSlot }) => {
  const navigate = useNavigate();
  const openBook = useOpenBook();
  const [html, setHtml] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let left = false;
    setHtml(undefined);
    setFailed(false);
    readFrontSite(slot)
      .then((read) => !left && setHtml(read))
      .catch(() => !left && setFailed(true));
    return () => {
      left = true;
    };
  }, [slot]);

  const go = useCallback(
    (href: string) => {
      if (openBook(href)) return;
      const to = innerHref(base, href);
      if (to) navigate(to);
    },
    [base, navigate, openBook],
  );

  const filled = useMemo(() => html && fillNews(html, latestNews(newsIn(i18n.language, NEWS), NEWS_COUNT)), [html]);
  const title = i18n.t(slot === "home" ? "pages:altsis.home" : "pages:altsis.start.name");
  if (failed) {
    return (
      <p className={shell.empty} role="alert">
        {i18n.t("pages:altsis.failed")}
      </p>
    );
  }
  return (
    <div className={shell.frame}>
      {filled && <SiteView html={filled} title={title} fill onGo={go} />}
      <BookReader />
    </div>
  );
};

export default FrontPage;
