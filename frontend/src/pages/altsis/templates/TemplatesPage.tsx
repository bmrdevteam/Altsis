import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { pageHref } from "../altsisPath";
import { Choices } from "../parts";
import shell from "../altsis.module.scss";
import { findChapters, readCatalog, TCatalog, TCatalogTemplate, TChapterKey } from "./catalog";
import { SheetThumb } from "./Sheet";
import TemplateCard, { useCover } from "./TemplateCard";
import TemplateViewer from "./TemplateViewer";
import style from "./templates.module.scss";

/** 머리에 펼쳐 놓을 석 장 */
const FAN: Record<string, readonly string[]> = {
  ko: ["activity-purchase", "activity-award-certificate", "activity-absence"],
  en: ["activity-en-field-trip", "pack-us-high-school", "activity-en-absence"],
};
const VIEW = "view";

const useCatalog = () => {
  const [catalog, setCatalog] = useState<TCatalog>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    readCatalog(i18n.language)
      .then((read) => !left && setCatalog(read))
      .catch(() => !left && setFailed(true));
    return () => {
      left = true;
    };
  }, []);
  return { catalog, failed };
};

const FanPaper = ({ template, to }: { template: TCatalogTemplate; to: string }) => (
  <Link to={to} aria-label={template.title}>
    <SheetThumb draw={useCover(template)} />
  </Link>
);

const BoardLink = ({ template, to }: { template: TCatalogTemplate; to: string }) => (
  <Link to={to}>
    <i style={{ background: resolveBoardCoverColor(template.payload?.coverColor, template.title) }} />
    {template.title}
  </Link>
);

/** 템플릿 카탈로그: 완성된 모습을 갈래마다 펼쳐 놓는다. 고른 것은 주소(?view=)에 있어 뒤로 가기와 링크가 듣는다 */
const TemplatesPage = ({ base }: { base: string }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { catalog, failed } = useCatalog();
  const [chapter, setChapter] = useState<TChapterKey | "">("");
  const [query, setQuery] = useState("");
  const byKey = useMemo(() => new Map(catalog?.templates.map((one) => [one.key, one])), [catalog]);
  const chapters = useMemo(() => (catalog ? findChapters(catalog, chapter, query.trim()) : []), [catalog, chapter, query]);
  const pick = (keys: readonly string[] = []) => keys.flatMap((key) => byKey.get(key) ?? []);

  const home = pageHref(base, "templates");
  const hrefOf = (key: string) => `${home}?${VIEW}=${key}`;
  const shown = byKey.get(params.get(VIEW) ?? "");
  const turn = (step: number) => {
    const order = chapters.flatMap(({ boards, items }) => [...boards, ...items]);
    const at = order.indexOf(shown?.key ?? "");
    // 걸러 낸 것을 보고 있었으면 맨 앞부터
    const next = at < 0 ? order[0] : order[(at + step + order.length) % order.length];
    if (next) navigate(hrefOf(next), { replace: true });
  };
  const names = (key: TChapterKey) => i18n.t(`pages:altsis.templates.chapter.${key}`);

  return (
    <>
      <header className={`${shell.head} ${style.head}`}>
        <h1>{i18n.t("pages:altsis.templates.title")}</h1>
        <div className={style.fan}>
          {pick(FAN[i18n.language]).map((one) => (
            <FanPaper key={one.key} template={one} to={hrefOf(one.key)} />
          ))}
        </div>
      </header>
      <div className={style.tools}>
        {catalog && (
          <Choices<TChapterKey | "">
            label={i18n.t("pages:altsis.templates.chapters")}
            value={chapter}
            onChange={setChapter}
            options={[{ value: "", label: i18n.t("pages:altsis.all") }, ...catalog.chapters.map(({ key }) => ({ value: key, label: names(key) }))]}
          />
        )}
        <input type="search" value={query} placeholder={i18n.t("common:template.search")} aria-label={i18n.t("common:template.search")} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className={style.chapters}>
        {chapters.map(({ key, boards, items }) => (
          <section key={key}>
            <h2>{names(key)}</h2>
            {boards.length > 0 && (
              <div className={style.boards}>
                {pick(boards).map((one) => (
                  <BoardLink key={one.key} template={one} to={hrefOf(one.key)} />
                ))}
              </div>
            )}
            <div className={style.grid}>
              {pick(items).map((one) => (
                <TemplateCard key={one.key} template={one} to={hrefOf(one.key)} />
              ))}
            </div>
          </section>
        ))}
        {failed && (
          <p className={shell.empty} role="alert">
            {i18n.t("pages:altsis.failed")}
          </p>
        )}
        {catalog && !chapters.length && <p className={shell.empty}>{i18n.t("pages:altsis.templates.none")}</p>}
      </div>
      {shown && <TemplateViewer template={shown} inside={pick(shown.inside)} hrefOf={hrefOf} onTurn={turn} onClose={() => navigate(home)} />}
    </>
  );
};

export default TemplatesPage;
