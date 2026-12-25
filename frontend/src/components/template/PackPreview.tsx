/**
 * @file 꾸러미 미리 보기(#2791). 템플릿 고르기 창(TemplatePicker)의 미리 보기 자리에 들어간다.
 * 담긴 것을 갈래마다 보여 주고(갈래를 꺼서 뺄 수 있다), 고른 학기에 적용하면 들어갈 것과 건너뛸 것을 서버에 물어 줄마다 적는다.
 * 미리 보기는 아무것도 쓰지 않는다. 적용한 뒤에는 같은 자리에 결과(들어간 것·건너뛴 것·실패)를 보여 준다.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TPackPart,
  TPackPayload,
  TPackPlan,
  TPackPlanItem,
  TPackTarget,
} from "types/template";
import {
  isPackResult,
  isSeasonAssign,
  packCanApply,
  packGroupOf,
  packGroups,
  packItemNote,
  packItemState,
  packSummary,
} from "./packTemplates";
import style from "./template.module.scss";

export type TPackSeason = { _id: string; year?: string; term?: string };

type Props = {
  templateId: string;
  payload: TPackPayload;
  /** 대상 학교의 학기들 */
  seasons: TPackSeason[];
  target: TPackTarget;
  /** 학기나 갈래를 바꿨을 때 */
  onTarget: (next: TPackTarget) => void;
  /** 이 꾸러미를 방금 적용한 결과. 없으면 미리 보기를 불러온다 */
  result: TPackPlan | null;
  /** 「적용」을 누를 수 있는지가 바뀔 때 */
  onCanApply: (can: boolean) => void;
};

const STATE_CLASS: Record<string, string> = {
  add: style.packNoteAdd,
  done: style.packNoteAdd,
  failed: style.packNoteFailed,
};

const PackPreview = ({
  templateId,
  payload,
  seasons,
  target,
  onTarget,
  result,
  onCanApply,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const seasonSelectId = useId();
  const groups = useMemo(() => packGroups(payload), [payload]);
  const [plan, setPlan] = useState<TPackPlan | null>(null);
  const [planFailed, setPlanFailed] = useState(false);
  const turn = useRef(0);
  const partsKey = target.parts.join(",");

  useEffect(() => {
    // 늦게 온 앞 물음의 답은 버린다
    const mine = ++turn.current;
    setPlan(null);
    setPlanFailed(false);
    if (result) return;
    TemplateAPI.CPreviewPack({ params: { _id: templateId }, data: target })
      .then(({ plan: loaded }) => {
        if (mine === turn.current) setPlan(loaded);
      })
      .catch(() => {
        if (mine === turn.current) setPlanFailed(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- target은 그릴 때마다 새 객체일 수 있어 값으로 견준다
  }, [TemplateAPI, templateId, target.school, target.season, partsKey, result]);

  const shown = result ?? plan;
  const canApply = packCanApply(shown);
  useEffect(() => {
    onCanApply(canApply);
  }, [canApply, onCanApply]);

  const togglePart = (part: TPackPart) =>
    onTarget({
      ...target,
      parts: target.parts.includes(part)
        ? target.parts.filter((one) => one !== part)
        : [...target.parts, part],
    });

  const itemsOf = (part: TPackPart): TPackPlanItem[] =>
    (shown?.items ?? []).filter((item) => packGroupOf(item) === part);

  return (
    <div className={style.packPane}>
      <div className={style.packSeason}>
        <label className={style.fieldLabel} htmlFor={seasonSelectId}>
          {t("template.pack.season")}
        </label>
        <select
          id={seasonSelectId}
          className={style.search}
          value={target.season ?? ""}
          onChange={(e) =>
            onTarget({ ...target, season: e.target.value || undefined })
          }
        >
          <option value="">{t("template.pack.noSeason")}</option>
          {seasons.map((season) => (
            <option key={season._id} value={season._id}>
              {[season.year, season.term].filter(Boolean).join(" ")}
            </option>
          ))}
        </select>
      </div>
      <div
        className={`${style.packSummary} ${shown && isPackResult(shown) && !shown.complete ? style.packSummaryFailed : ""}`}
        role={
          shown && isPackResult(shown) && !shown.complete ? "alert" : "status"
        }
      >
        {shown
          ? packSummary(shown)
          : planFailed
            ? t("template.pack.planFailed")
            : t("template.loading")}
      </div>
      {groups.map((group) => {
        const on = target.parts.includes(group.part);
        const items = on ? itemsOf(group.part) : [];
        const label = t(`template.pack.part.${group.part}`);
        return (
          <section
            key={group.part}
            className={style.packGroup}
            aria-label={label}
          >
            <label className={style.packGroupHead}>
              <input
                type="checkbox"
                checked={on}
                onChange={() => togglePart(group.part)}
              />
              <span className={style.packGroupName}>{label}</span>
              <span className={style.rowMeta}>{group.names.length}</span>
            </label>
            <ul
              className={`${style.packItems} ${on ? "" : style.packItemsOff}`}
            >
              {items.length > 0
                ? items.map((item) => (
                    <li key={`${item.part}-${item.name}`} className={style.row}>
                      <span className={style.rowLabel}>
                        {isSeasonAssign(item)
                          ? t("template.pack.assign", { name: item.name })
                          : item.name}
                      </span>
                      <span
                        className={`${style.rowMeta} ${STATE_CLASS[packItemState(item)] ?? ""}`}
                      >
                        {packItemNote(item)}
                      </span>
                    </li>
                  ))
                : group.names.map((name) => (
                    <li key={name} className={style.row}>
                      <span className={style.rowLabel}>{name}</span>
                    </li>
                  ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

export default PackPreview;
