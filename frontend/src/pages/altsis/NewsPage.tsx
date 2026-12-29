import i18n from "i18n";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatLongDay } from "i18n/format";
import { newsHref } from "./altsisPath";
import { NEWS } from "./news.generated";
import { matchNews, newsIn, TNewsDay } from "./newsList";
import { KeyCap, KeyFinder, PageHead, TKeyFilter } from "./parts";
import shell from "./altsis.module.scss";
import style from "./news.module.scss";

const PULL = "https://github.com/bmrdevteam/altsis/pull/";

const dayName = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return formatLongDay({ year, month, day }, "ymd");
};

const NewsDay = ({ base, day, open }: { base: string; day: TNewsDay; open: boolean }) => (
  <section className={style.day}>
    <h2>{dayName(day.day)}</h2>
    <div>
      <ul className={style.big}>
        {day.big.map(({ pull, key, title, text, to }) => (
          <li key={`${pull}-${title}`}>
            <KeyCap name={key} />
            <p>
              <b>{title}</b>
              {text}
            </p>
            {newsHref(base, to) && <Link to={newsHref(base, to)}>{i18n.t(to.startsWith("learn") ? "pages:altsis.learn.name" : "pages:altsis.news.detail")}</Link>}
          </li>
        ))}
      </ul>
      {day.small.length > 0 && (
        <details open={open || undefined}>
          <summary>{i18n.t("pages:altsis.news.small", { n: day.small.length })}</summary>
          <ul className={i18n.language === "en" ? style.numbers : undefined}>
            {day.small.map(({ pull, title }) => (
              <li key={pull}>
                <a href={`${PULL}${pull}`} target="_blank" rel="noopener noreferrer">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  </section>
);

/** 새 소식: 이 서버에 올라간 것만, 날짜마다 */
const NewsPage = ({ base }: { base: string }) => {
  const [filter, setFilter] = useState<TKeyFilter>("");
  const [query, setQuery] = useState("");
  const news = useMemo(() => newsIn(i18n.language, NEWS), []);
  const days = matchNews(news, filter, query.trim());
  return (
    <>
      <PageHead name={i18n.t("pages:altsis.news.name")} title={i18n.t("pages:altsis.news.title")}>
        <KeyFinder filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} placeholder={i18n.t("pages:altsis.news.find")} />
      </PageHead>
      <div className={style.list}>
        {days.map((day) => (
          <NewsDay key={day.day} base={base} day={day} open={Boolean(query.trim())} />
        ))}
        {!days.length && <p className={shell.empty}>{i18n.t("pages:altsis.news.none")}</p>}
      </div>
    </>
  );
};

export default NewsPage;
