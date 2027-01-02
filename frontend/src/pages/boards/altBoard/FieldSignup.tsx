import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { countKey } from "i18n/countKey";
import { TAltFormField } from "types/altForm";
import { fieldDisplayLabel } from "./formBuilderPresets";
import FormIcon from "./FormIcon";
import type { FormIconName } from "./formIcons";
import SignupSlots from "./SignupSlots";
import {
  applySignupRule,
  isChoiceField,
  isPickable,
  signupCandidates,
  signupRuleOf,
  SIGNUP_MODES,
  switchSignupMode,
  TSignupMemory,
  TSignupMode,
  TSignupRule,
} from "./signupRule";
import style from "./signup.module.scss";

type Props = {
  /** 고급 설정을 연 문항 */
  field: TAltFormField;
  fields: TAltFormField[];
  onChange: (fields: TAltFormField[]) => void;
  /** 저장한 양식의 id. 새 양식이면 없다. */
  formId?: string | null;
  /** 저장하지 않은 고침이 있는지 */
  isDirty: boolean;
  /** 「복수 응답」을 켰는지. 켜면 한 사람이 여러 자리를 신청할 수 있어 알린다. */
  allowsMultiple: boolean;
  /** 자리를 만들기 전에 양식을 저장한다. 저장했으면 양식 id를 준다. */
  onSave: () => Promise<string | null>;
};

const MODE_ICONS: Record<TSignupMode, FormIconName> = {
  none: "all_inclusive",
  firstCome: "group",
  reserve: "grid_view",
  slots: "schedule",
};

/**
 * 문항의 「고급 설정」에 있는 「신청 방식」. 자리를 나누는 활동만 쓰므로 연 사람에게만 보인다.
 * 규칙은 활동에 하나라, 규칙에 든 문항은 어디서 열어도 같은 것이 보이고 들지 않은 문항에는 넣는 단추만 보인다.
 */
const FieldSignup = ({ field, fields, onChange, formId, isDirty, allowsMultiple, onSave }: Props) => {
  const { t } = useTranslation("forms");
  const saved = signupRuleOf(fields);
  // 자리 예약에서 문항을 하나만 남기면 저장 값은 선착순과 같다. 고르는 동안에는 고른 방식을 그대로 보인다.
  const [chosen, setChosen] = useState<TSignupMode | null>(null);
  const memory = useRef<TSignupMemory>({}); // 다른 방식을 눌러 보고 돌아와도 고른 문항이 그대로다
  const isSameKind = saved.mode !== "none" && saved.mode !== "slots" && (chosen === "reserve" || chosen === "firstCome");
  const rule: TSignupRule = { ...saved, mode: isSameKind && saved.fieldIds.length === 1 ? chosen! : saved.mode };
  const candidates = signupCandidates(fields, rule);
  const picked = fields.filter((field) => rule.fieldIds.includes(field._id));

  const isIn = rule.fieldIds.includes(field._id);

  const write = (next: TSignupRule) => {
    setChosen(next.mode);
    onChange(applySignupRule(fields, next));
  };
  const pickMode = (mode: TSignupMode) => {
    if (mode === rule.mode) return;
    memory.current[rule.mode] = rule;
    write(switchSignupMode(fields, rule, mode, field._id, memory.current));
  };
  const addField = (id: string) => write({ ...rule, mode: rule.mode === "slots" ? "slots" : "reserve", fieldIds: [...rule.fieldIds, id] });

  const countWord = rule.mode === "firstCome" ? "people" : rule.mode === "reserve" ? "requests" : "seats";
  const lead = rule.mode === "firstCome" ? (picked.every(isChoiceField) ? "perOption" : "perValue") : rule.mode === "slots" ? "slots" : "reserve";

  if (!isIn && !isPickable(field)) return null;
  if (!isIn && rule.mode !== "none") {
    return (
      <section className={style.signup} aria-label={t("signup.title")}>
        <h5 className={style.title}>{t("signup.title")}</h5>
        <div className={style.rule}>
          <strong>{t(`signup.mode.${rule.mode}`)}</strong>
          <span>{picked.map(fieldDisplayLabel).join(" · ")}</span>
          <button type="button" className={style.plain} onClick={() => addField(field._id)}>
            {t("signup.join")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={style.signup} aria-label={t("signup.title")}>
      <h5 className={style.title}>{t("signup.title")}</h5>
      <div className={style.modes} role="radiogroup" aria-label={t("signup.title")}>
        {SIGNUP_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={rule.mode === mode}
            className={`${style.mode} ${rule.mode === mode ? style.modeOn : ""}`}
            onClick={() => pickMode(mode)}
          >
            <FormIcon name={MODE_ICONS[mode]} size={22} />
            <span className={style.modeText}>
              <strong>{t(`signup.mode.${mode}`)}</strong>
              <small>{t(`signup.example.${mode}`)}</small>
            </span>
          </button>
        ))}
      </div>

      {rule.mode !== "none" && (
        <div className={style.rule}>
          {rule.mode !== "firstCome" &&
            picked.map((one) => (
              <span key={one._id} className={style.chip}>
                {fieldDisplayLabel(one)}
                {picked.length > 1 && (
                  <button
                    type="button"
                    aria-label={t("signup.dropField", { name: fieldDisplayLabel(one) })}
                    onClick={() => write({ ...rule, fieldIds: rule.fieldIds.filter((id) => id !== one._id) })}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          {rule.mode !== "firstCome" && candidates.length > 0 && (
            <select className={style.add} value="" aria-label={t("signup.pickField")} onChange={(e) => e.target.value && addField(e.target.value)}>
              <option value="">+</option>
              {candidates.map((one) => (
                <option key={one._id} value={one._id}>
                  {fieldDisplayLabel(one)}
                </option>
              ))}
            </select>
          )}
          <span className={style.limit}>
            {t(`signup.lead.${lead}`)}
            <LimitInput value={rule.limit} label={t("signup.limit")} onChange={(limit) => write({ ...rule, limit })} />
            {t(countKey(`signup.unit.${countWord}`, rule.limit))}
          </span>
        </div>
      )}

      {rule.mode !== "none" && allowsMultiple && <p className={style.notice}>{t("signup.multipleNotice")}</p>}

      {rule.mode === "slots" && <SignupSlots fields={fields} formId={formId} isDirty={isDirty} onSave={onSave} />}
    </section>
  );
};

/** 지우고 다시 적는 동안에는 빈칸으로 두고, 칸을 나갈 때 1 이상으로 맞춘다. */
const LimitInput = ({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      min={1}
      inputMode="numeric"
      className={style.number}
      aria-label={label}
      value={draft ?? String(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        const next = Math.floor(Number(e.target.value));
        if (e.target.value !== "" && next >= 1) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
};

export default FieldSignup;
