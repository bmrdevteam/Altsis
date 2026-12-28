/**
 * 「기본 템플릿」 창: 저장소의 기본 템플릿과 「공개 템플릿」을 견주어, 넣을 것 · 바꿀 것 · 뺄 것을 보여 주고 고른 대로 맞춘다.
 * 바꾸거나 빼면 되돌릴 수 없으므로, 넣은 뒤 아무도 고치지 않은 것만 미리 골라 둔다. 사람이 고쳤거나 만든 것은 직접 골라야 한다.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import TemplateDialog from "components/template/page/TemplateDialog";
import base from "components/template/template.module.scss";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TDefaultsPlan, TDefaultsRow, TFileRow, TTemplateKind } from "types/template";
import { metaOf } from "./TemplateGroupCard";
import style from "./publicTemplates.module.scss";

type Props = { onDone: (rows: TFileRow[]) => void; onClose: () => void };

const CHANGES = ["update", "remove"] as const;
type TPicks = Record<(typeof CHANGES)[number], string[]>;
const untouchedOf = (rows: TDefaultsRow[]) => rows.filter(({ untouched }) => untouched).map(({ _id }) => _id);

const DefaultsDialog = ({ onDone, onClose }: Props) => {
  const { t } = useTranslation("common");
  const { RDefaultTemplates, CDefaultTemplates } = useTemplateAPI();
  const [plan, setPlan] = useState<TDefaultsPlan | null>(null);
  const [failed, setFailed] = useState(false);
  const [picks, setPicks] = useState<TPicks>({ update: [], remove: [] });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    RDefaultTemplates()
      .then(({ plan: found }) => {
        if (!live) return;
        setPlan(found);
        setPicks({ update: untouchedOf(found.update), remove: untouchedOf(found.remove) });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [RDefaultTemplates]);

  const count = (plan?.add.length ?? 0) + picks.update.length + picks.remove.length;
  const apply = async () => {
    setBusy(true);
    try {
      const { result } = await CDefaultTemplates({ data: picks });
      onDone(result.items.map(({ key, action, title, status }) => ({ key, action, name: title || key, status })));
    } catch (err) {
      ALERT_ERROR(err);
      setBusy(false);
    }
  };
  const toggle = (list: keyof TPicks, ids: string[], on: boolean) =>
    setPicks((prev) => ({ ...prev, [list]: on ? [...prev[list].filter((id) => !ids.includes(id)), ...ids] : prev[list].filter((id) => !ids.includes(id)) }));

  const kindOf = (kind: TTemplateKind) => t(`template.kind.${kind}`);
  const isEmpty = plan && !plan.add.length && !plan.update.length && !plan.remove.length;
  return (
    <TemplateDialog
      title={t("template.defaults.title")}
      busy={busy}
      wide
      onClose={onClose}
      actions={
        plan &&
        !isEmpty && (
          <button type="button" className={base.primaryBtn} disabled={busy || !count} onClick={apply}>
            {t(busy ? "template.applying" : "template.apply")}
          </button>
        )
      }
    >
      {!plan && <p className={base.empty}>{t(failed ? "template.loadFailed" : "template.loading")}</p>}
      {isEmpty && <p className={base.empty}>{t("template.defaults.none")}</p>}
      {plan &&
        CHANGES.filter((list) => plan[list].length > 0).map((list) => {
          const ids = plan[list].map(({ _id }) => _id);
          return (
            <section key={list} className={style.defaults}>
              <label className={style.defaultsHead}>
                <input type="checkbox" checked={picks[list].length === ids.length} onChange={(e) => toggle(list, ids, e.target.checked)} />
                {t(`template.defaults.${list}`)}
                <span>
                  {picks[list].length}/{ids.length}
                </span>
              </label>
              <ul>
                {plan[list].map((one) => (
                  <li key={one._id}>
                    <label>
                      <input type="checkbox" checked={picks[list].includes(one._id)} onChange={(e) => toggle(list, [one._id], e.target.checked)} />
                      <strong>{one.title}</strong>
                      <span>{[kindOf(one.kind), metaOf(one)].filter(Boolean).join(" · ")}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      {plan && plan.add.length > 0 && (
        <section className={style.defaults}>
          <h4 className={style.defaultsHead}>
            {t("template.defaults.add")}
            <span>{plan.add.length}</span>
          </h4>
          <ul>
            {plan.add.map(({ kind, title }) => (
              <li key={`${kind}${title}`}>
                <strong>{title}</strong>
                <span>{kindOf(kind)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </TemplateDialog>
  );
};

export default DefaultsDialog;
