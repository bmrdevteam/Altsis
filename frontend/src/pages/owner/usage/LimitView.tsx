/** 「상한」: 아카데미마다 쓴 양과 상한. 상한이 없는 것은 쓴 양만 적는다. 넓은 화면은 표, 좁은 화면은 카드. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { Segmented } from "components/panel/Panel";
import { useAppNavigate } from "hooks/useAppNavigate";
import AcademyMark from "pages/owner/academies/AcademyMark";
import { RESOURCES, TAmount, TLevel, TResource, TUsageAcademy, academyLevel, amountText, byUrgency, levelOf, ratioOf, sumUsed } from "./usageModel";
import useCards from "./useCards";
import style from "./usage.module.scss";

type Filter = "all" | Exclude<TLevel, "ok">;

const Amount = ({ resource, amount }: { resource: TResource; amount: TAmount }) => {
  const { t } = useTranslation("owner");
  const { used, limit } = amountText(resource, amount);
  const ratio = ratioOf(amount);
  const level = levelOf(resource, amount);
  return (
    <span className={`${style.amount} ${style[level]}`}>
      <span className={style.numbers}>
        {amount.used == null ? <b aria-label={t("usage.notMeasured")}>{used}</b> : <b>{used}</b>}
        {limit && ` ${resource === "seats" ? t("plans.seatsLimit", { n: limit }) : `/ ${limit}`}`}
      </span>
      {ratio != null && (
        <span className={style.track} aria-hidden="true">
          <span style={{ width: `${Math.min(1, ratio) * 100}%` }} />
        </span>
      )}
    </span>
  );
};

const LimitView = ({ academies }: { academies: TUsageAcademy[] }) => {
  const { t } = useTranslation("owner");
  const navigate = useAppNavigate();
  const cards = useCards();
  const [filter, setFilter] = useState<Filter>("all");

  const inLevel = (level: Filter) => (level === "all" ? academies : academies.filter((academy) => academyLevel(academy) === level));
  const shown = byUrgency(inLevel(filter));
  const open = ({ academyId }: TUsageAcademy) => navigate({ pathname: `/owner/academies/${academyId}`, hash: "plans" });

  const totalText = (resource: TResource) => {
    const used = sumUsed(shown, resource);
    const { used: text } = amountText(resource, { used, limit: null });
    if (used == null || resource === "storage" || resource === "files") return text;
    return resource === "seats" ? t("plans.seats", { n: text }) : t(`usage.unit.${resource}` as const, { n: text });
  };

  return (
    <>
      <div className={style.filter}>
        <Segmented
          label={t("usage.filter.label")}
          value={filter}
          options={(["all", "near", "over"] as const).map((level) => ({
            value: level,
            label: `${t(`usage.filter.${level}` as const)} ${inLevel(level).length}`,
          }))}
          onChange={setFilter}
        />
      </div>
      {!shown.length && <p className={style.empty}>{t("usage.noAcademy")}</p>}
      {shown.length > 0 && cards && (
        <ul className={style.cards}>
          {shown.map((academy) => (
            <li key={academy.academyId}>
              <button type="button" className={style.cardHead} onClick={() => open(academy)}>
                <AcademyMark academy={academy} />
                <span className={style.cardName}>{academy.academyName}</span>
                <Svg type="chevronRight" width="20px" height="20px" />
              </button>
              <dl className={style.meters}>
                {RESOURCES.map((resource) => (
                  <div key={resource}>
                    <dt>{t(`usage.resource.${resource}` as const)}</dt>
                    <dd>
                      <Amount resource={resource} amount={academy[resource]} />
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {shown.length > 0 && !cards && (
        <div className={style.frame}>
          <table className={style.table}>
            <thead>
              <tr>
                <th scope="col">{t("usage.academy")}</th>
                {RESOURCES.map((resource) => (
                  <th key={resource} scope="col">
                    {t(`usage.resource.${resource}` as const)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className={style.total}>
                <th scope="row">{t("plans.total")}</th>
                {RESOURCES.map((resource) => (
                  <td key={resource}>{totalText(resource)}</td>
                ))}
              </tr>
              {shown.map((academy) => (
                <tr key={academy.academyId}>
                  <th scope="row">
                    <button type="button" className={style.name} onClick={() => open(academy)}>
                      <AcademyMark academy={academy} />
                      {academy.academyName}
                    </button>
                  </th>
                  {RESOURCES.map((resource) => (
                    <td key={resource}>
                      <Amount resource={resource} amount={academy[resource]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

export default LimitView;
