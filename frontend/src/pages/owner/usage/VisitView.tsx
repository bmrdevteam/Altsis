/** 「접속」: 아카데미 주소를 연 것이 사람인지 봇인지. 이름을 밝힌 봇만 가려진다(backend/src/constants/bots.js). */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Panel from "components/panel/Panel";
import AcademyMark from "pages/owner/academies/AcademyMark";
import { TBot, TUsageReport, TVisits, VISITORS, byVisits, shortCount, sumVisits, visitTotal } from "./usageModel";
import useCards from "./useCards";
import style from "./usage.module.scss";

const Shares = ({ visits }: { visits: TVisits }) => (
  <span className={style.shares} aria-hidden="true">
    {VISITORS.filter((key) => visits[key] > 0).map((key) => (
      <span key={key} className={style[key]} style={{ flexGrow: visits[key] }} />
    ))}
  </span>
);

const Bots = ({ bots }: { bots: TBot[] }) => {
  const { t } = useTranslation("owner");
  return (
    <Panel title={t("usage.bots.title")}>
      <ul className={style.bots}>
        {bots.map(({ name, purpose, count }) => (
          <li key={name}>
            <span className={style.botName}>
              {name}
              <small>{t(`usage.bots.${purpose}` as const)}</small>
            </span>
            <span className={style.track} aria-hidden="true">
              <span className={purpose === "search" ? style.search : style.ai} style={{ width: `${(count / bots[0].count) * 100}%` }} />
            </span>
            <span className={style.botCount}>{shortCount(count)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
};

type Row = { key: string; name: ReactNode; visits: TVisits; total?: boolean };

const VisitView = ({ report: { academies, unknownVisits, bots } }: { report: TUsageReport }) => {
  const { t } = useTranslation("owner");
  const cards = useCards();
  const all = sumVisits([...academies.map(({ visits }) => visits), unknownVisits]);

  if (!academies.some(({ visits }) => visits)) return <p className={style.empty}>{t("usage.visitsOff")}</p>;
  if (!visitTotal(all)) return <p className={style.empty}>{t("usage.noVisits")}</p>;

  const rows: Row[] = [
    { key: "total", name: t("plans.total"), visits: all, total: true },
    ...byVisits(academies).flatMap((academy) =>
      academy.visits
        ? [
            {
              key: `academy ${academy.academyId}`,
              name: (
                <>
                  <AcademyMark academy={academy} />
                  {academy.academyName}
                </>
              ),
              visits: academy.visits,
            },
          ]
        : []
    ),
    ...(unknownVisits ? [{ key: "unknown", name: t("usage.unknownAddress"), visits: unknownVisits }] : []),
  ];

  return (
    <>
      {cards ? (
        <ul className={style.cards}>
          {rows.map(({ key, name, visits }) => (
            <li key={key}>
              <div className={style.cardHead}>
                <span className={style.name}>{name}</span>
              </div>
              <Shares visits={visits} />
              <dl className={style.legend}>
                {VISITORS.map((visitor) => (
                  <div key={visitor}>
                    <dt className={`${style.dot} ${style[visitor]}`}>{t(`usage.visitor.${visitor}` as const)}</dt>
                    <dd>{shortCount(visits[visitor])}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className={style.frame}>
          <table className={style.table}>
            <thead>
              <tr>
                <th scope="col">{t("usage.academy")}</th>
                {VISITORS.map((visitor) => (
                  <th key={visitor} scope="col">
                    <span className={`${style.dot} ${style[visitor]}`}>{t(`usage.visitor.${visitor}` as const)}</span>
                  </th>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, name, visits, total }) => (
                <tr key={key} className={total ? style.total : undefined}>
                  <th scope="row">
                    <span className={style.name}>{name}</span>
                  </th>
                  {VISITORS.map((visitor) => (
                    <td key={visitor}>{shortCount(visits[visitor])}</td>
                  ))}
                  <td>
                    <Shares visits={visits} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {bots.length > 0 && <Bots bots={bots} />}
    </>
  );
};

export default VisitView;
