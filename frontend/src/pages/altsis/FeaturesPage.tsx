import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import ScreenDemo from "components/screenDemo/ScreenDemo";
import { docLinkHref, pageHref } from "./altsisPath";
import { matchFeature, readFeatures, TFeature } from "./featureDoc";
import { KeyCap, KeyFinder, MenuPath, Notes, PageHead, TKeyFilter } from "./parts";
import shell from "./altsis.module.scss";
import style from "./features.module.scss";

const FeatureItem = ({ base, feature }: { base: string; feature: TFeature }) => (
  <article id={feature.id} className={style.feature}>
    <h3>{feature.title}</h3>
    <p className={style.intro}>{feature.intro}</p>
    <div className={style.where}>
      <MenuPath path={feature.path} />
      <span>{feature.who}</span>
    </div>
    <div className={style.columns}>
      <ul className={style.does}>
        {feature.does.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {feature.scene ? (
        <figure className={style.screen}>
          <ScreenDemo scene={feature.scene} label={i18n.t("pages:altsis.features.demo", { name: feature.title })} />
        </figure>
      ) : (
        <Notes notes={feature.notes} />
      )}
    </div>
    {feature.scene && <Notes notes={feature.notes} />}
    {feature.lessons.length > 0 && (
      <p className={style.lessons}>
        {feature.lessons.map((link) => (
          <Link key={link.id} to={docLinkHref(base, link)}>
            {link.title}
          </Link>
        ))}
      </p>
    )}
  </article>
);

/** 기능을 키마다 하나씩 설명한다 */
const FeaturesPage = ({ base, docs }: { base: string; docs: Record<string, string> }) => {
  const { hash } = useLocation();
  const [filter, setFilter] = useState<TKeyFilter>("");
  const [query, setQuery] = useState("");
  const groups = useMemo(() => readFeatures(docs), [docs]);
  const shown = groups
    .filter(({ key }) => !filter || key === filter)
    .map((group) => ({ ...group, features: group.features.filter((feature) => matchFeature(feature, query.trim())) }))
    .filter(({ features }) => features.length > 0);

  // 자리(#)를 열면 거른 것을 풀고 그 기능으로 간다
  useEffect(() => {
    if (!hash) return;
    setFilter("");
    setQuery("");
    requestAnimationFrame(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView?.({ block: "start" }));
  }, [hash]);

  return (
    <>
      <PageHead name={i18n.t("pages:altsis.features.name")} title={i18n.t("pages:altsis.features.title")}>
        <KeyFinder filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} placeholder={i18n.t("pages:altsis.features.find")} />
      </PageHead>
      <section className={style.page}>
        <nav className={style.index} aria-label={i18n.t("pages:altsis.features.index")}>
          {shown.map(({ key, features }) => (
            <div key={key}>
              <KeyCap name={key} />
              {features.map(({ id, title }) => (
                <Link key={id} to={pageHref(base, "features", id)}>
                  {title}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className={style.list}>
          {shown.map(({ key, title, features }) => (
            <section key={key}>
              <header className={style.group}>
                <KeyCap name={key} big />
                <h2>{title}</h2>
              </header>
              {features.map((feature) => (
                <FeatureItem key={feature.id} base={base} feature={feature} />
              ))}
            </section>
          ))}
          {!shown.length && <p className={shell.empty}>{i18n.t("pages:altsis.features.none")}</p>}
        </div>
      </section>
    </>
  );
};

export default FeaturesPage;
