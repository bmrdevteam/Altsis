/** 만드는 화면의 「이어 쓸 활동」: 낸 응답에서 어느 활동을 이어 쓰고, 어느 답을 옮길지 정한다. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Segmented } from "components/panel/Panel";
import type { TNextActivity } from "types/activityLink";
import type { TAltForm, TAltFormField } from "types/altForm";
import row from "../answers/fieldAnswerSettings.module.scss";
import { useFormSource } from "../formSource";
import SettingsHint from "../SettingsHint";

type Props = {
  boardId: string;
  formId?: string;
  fields: TAltFormField[];
  value?: TNextActivity | null;
  onChange: (next: TNextActivity | null) => void;
};

const TEXT = ["text", "textarea"];
const WORDS = [...TEXT, "select", "radio", "number"];
/** 답을 옮길 수 있는 짝인가(서버 services/activityNext.js의 carried와 같은 규칙) */
const fits = (from: TAltFormField, to: TAltFormField) => from.type === to.type || (TEXT.includes(to.type) && WORDS.includes(from.type));
const answered = (field: TAltFormField) => field.permission === "respondent" && !["content", "approval", "circulation", "aiChat", "counter"].includes(field.type) && !!field.label?.trim();

const NextSettings = ({ boardId, formId, fields, value, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const { AltFormAPI, source } = useFormSource();
  const [others, setOthers] = useState<TAltForm[]>([]);
  useEffect(() => {
    if (source) return;
    let alive = true;
    AltFormAPI.RAltForms({ query: { board: boardId } })
      .then(({ forms }) => alive && setOthers(forms.filter((form) => form._id !== formId && form.kind !== "app")))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 보드를 열 때 한 번
  }, [boardId, formId]);

  if (source || (!others.length && !value)) return null;
  const target = value ? others.find((form) => form._id === value.form) ?? others.find((form) => form.title === value.title) : undefined;
  const senders = fields.filter((field) => answered(field));
  const hasApproval = fields.some((field) => field.type === "approval");

  const choose = (id: string) => {
    const form = others.find((one) => one._id === id);
    if (!form) return onChange(null);
    const map = form.fields.filter(answered).flatMap((to) => {
      const from = senders.find((one) => one.label.trim() === to.label.trim() && fits(one, to));
      return from && !to.validation?.calc ? [{ from: from._id, to: to._id, toLabel: to.label }] : [];
    });
    onChange({ form: form._id, title: form.title, label: value?.label, when: hasApproval ? "approved" : "submitted", map });
  };
  const connect = (to: TAltFormField, from: string) => {
    const rest = value!.map.filter((one) => one.to !== to._id && !(one.to === undefined && one.toLabel === to.label));
    onChange({ ...value!, map: from ? [...rest, { from, to: to._id, toLabel: to.label }] : rest });
  };

  return (
    <div className={`${row.rows} ${row.next}`}>
      <div className={row.row}>
        <span>
          {t("builder.next.label")} <SettingsHint text={t("builder.next.hint")} />
        </span>
        <select aria-label={t("builder.next.label")} value={value ? target?._id ?? "gone" : ""} onChange={(event) => choose(event.target.value)}>
          <option value="">{t("builder.next.none")}</option>
          {value && !target && <option value="gone">{t("builder.next.gone", { title: value.title })}</option>}
          {others.map((form) => (
            <option key={form._id} value={form._id}>
              {form.title}
            </option>
          ))}
        </select>
      </div>
      {value && target && (
        <>
          <label className={row.row}>
            <span>{t("builder.next.button")}</span>
            <input value={value.label ?? ""} maxLength={30} placeholder={t("builder.next.buttonPlaceholder", { title: target.title })} onChange={(event) => onChange({ ...value, label: event.target.value })} />
          </label>
          {hasApproval && (
            <div className={row.row}>
              <span>{t("builder.next.when")}</span>
              <Segmented
                label={t("builder.next.when")}
                value={value.when}
                options={(["approved", "submitted"] as const).map((when) => ({ value: when, label: t(`builder.next.${when}`) }))}
                onChange={(when) => onChange({ ...value, when })}
              />
            </div>
          )}
          <div className={row.row} style={{ alignItems: "flex-start" }}>
            <span>{t("builder.next.map")}</span>
            <div className={row.map}>
              {target.fields
                .filter((to) => answered(to) && !to.validation?.calc)
                .map((to) => {
                  const choices = senders.filter((from) => fits(from, to));
                  if (!choices.length) return null;
                  const now = value.map.find((one) => one.to === to._id) ?? value.map.find((one) => one.toLabel === to.label);
                  return [
                    <select key={`${to._id}:from`} aria-label={to.label} value={now?.from ?? ""} onChange={(event) => connect(to, event.target.value)}>
                      <option value="">{t("builder.next.skip")}</option>
                      {choices.map((from) => (
                        <option key={from._id} value={from._id}>
                          {from.label}
                        </option>
                      ))}
                    </select>,
                    <em key={`${to._id}:arrow`} aria-hidden="true">
                      →
                    </em>,
                    <span key={to._id}>{to.label}</span>,
                  ];
                })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default NextSettings;
