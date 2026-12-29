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
  fields: TAltFormField[];
  onChange: (fields: TAltFormField[]) => void;
  /** 저장한 양식의 id. 새 양식이면 없다. */
  formId?: string | null;
  /** 저장하지 않은 고침이 있는지 */
  isDirty: boolean;
  /** 자리를 만들기 전에 양식을 저장한다. 저장했으면 양식 id를 준다. */
  onSave: () => Promise<string | null>;
};

const MODE_ICONS: Record<TSignupMode, FormIconName> = {
  none: "all_inclusive",
  firstCome: "group",
  reserve: "grid_view",
  slots: "schedule",
};

/** 활동 맨 위의 「신청 방식」. 문항마다 흩어져 있던 중복 검사를 활동 하나의 규칙으로 정한다. */
const SignupCard = ({ fields, onChange, formId, isDirty, onSave }: Props) => {
  const { t } = useTranslation("forms");
  const saved = signupRuleOf(fields);
  // 자리 예약에서 문항을 하나만 남기면 저장 값은 선착순과 같다. 고르는 동안에는 고른 방식을 그대로 보인다.
  const [chosen, setChosen] = useState<TSignupMode | null>(null);
  const memory = useRef<TSignupMemory>({}); // 다른 방식을 눌러 보고 돌아와도 고른 문항이 그대로다
  const isSameKind = saved.mode !== "none" && saved.mode !== "slots" && (chosen === "reserve" || chosen === "firstCome");
  const rule: TSignupRule = { ...saved, mode: isSameKind && saved.fieldIds.length === 1 ? chosen! : saved.mode };
  const candidates = signupCandidates(fields, rule);
  const picked = fields.filter((field) => rule.fieldIds.includes(field._id));

  const write = (next: TSignupRule) => {
    setChosen(next.mode);
    onChange(applySignupRule(fields, next));
  };
  const pickMode = (mode: TSignupMode) => {
    if (mode === rule.mode) return;
    memory.current[rule.mode] = rule;
    write(switchSignupMode(fields, rule, mode, memory.current));
  };
  const pickField = (id: string) => write({ ...rule, fieldIds: rule.mode === "firstCome" ? [id] : [...rule.fieldIds, id] });

  const countWord = rule.mode === "firstCome" ? "people" : rule.mode === "reserve" ? "requests" : "seats";
  const lead = rule.mode === "firstCome" ? (picked.every(isChoiceField) ? "perOption" : "perValue") : rule.mode === "slots" ? "slots" : "reserve";

  return (
    <section className={style.card} aria-label={t("signup.title")}>
      <h4 className={style.title}>{t("signup.title")}</h4>
      <div className={style.modes} role="radiogroup" aria-label={t("signup.title")}>
        {SIGNUP_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={rule.mode === mode}
            className={`${style.mode} ${rule.mode === mode ? style.modeOn : ""}`}
            disabled={mode !== "none" && rule.mode === "none" && candidates.length === 0}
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
          {picked.map((field) => (
            <span key={field._id} className={style.chip}>
              {fieldDisplayLabel(field)}
              {picked.length > 1 && (
                <button
                  type="button"
                  aria-label={t("signup.dropField", { name: fieldDisplayLabel(field) })}
                  onClick={() => write({ ...rule, fieldIds: rule.fieldIds.filter((id) => id !== field._id) })}
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {candidates.length > 0 && (
            <select className={style.add} value="" aria-label={t("signup.pickField")} onChange={(e) => e.target.value && pickField(e.target.value)}>
              <option value="">{rule.mode === "firstCome" ? t("signup.changeField") : "+"}</option>
              {candidates.map((field) => (
                <option key={field._id} value={field._id}>
                  {fieldDisplayLabel(field)}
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

export default SignupCard;
