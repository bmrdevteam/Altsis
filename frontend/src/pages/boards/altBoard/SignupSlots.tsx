import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { countKey } from "i18n/countKey";
import { TAltFormField } from "types/altForm";
import { dayKeyBriefLabel, isDayKey } from "./formDates";
import SlotMaker from "./SlotMaker";
import { signupRuleOf } from "./signupRule";
import { slotGroups, TSlotCombo } from "./slotValues";
import style from "./signup.module.scss";

type Props = {
  fields: TAltFormField[];
  formId?: string | null;
  isDirty: boolean;
  onSave: () => Promise<string | null>;
};

const slotLabel = (_id: string, value: string) => (isDayKey(value) ? dayKeyBriefLabel(value) : value);

/** 「정한 자리」로 만들어 둔 자리 목록. 만들기 전에 저장하지 않은 고침이 있으면 먼저 저장한다. */
const SignupSlots = ({ fields, formId, isDirty, onSave }: Props) => {
  const { t } = useTranslation("forms");
  const { AltSheetRowAPI } = useAPIv2();
  const [combos, setCombos] = useState<TSlotCombo[]>([]);
  const [makingFor, setMakingFor] = useState<string | null>(null);
  const ids = signupRuleOf(fields).fieldIds;

  const load = useCallback((id: string) => {
    AltSheetRowAPI.RAltSheetRowAvailableCombinations({ query: { form: id } })
      .then(({ combinations }) => setCombos(combinations || []))
      .catch(ALERT_ERROR);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- API 객체는 그릴 때마다 새로 만들어진다
  }, []);

  useEffect(() => {
    if (formId && !isDirty) load(formId);
  }, [formId, isDirty, load]);

  const openMaker = async () => {
    const needsSave = !formId || isDirty;
    if (needsSave && !window.confirm(t("slots.saveFirst"))) return;
    const id = needsSave ? await onSave() : formId;
    if (id) setMakingFor(id);
  };

  const groups = slotGroups(ids, combos, slotLabel);
  const total = groups.flatMap((group) => group.slots).reduce((sum, slot) => sum + slot.total, 0);

  return (
    <div className={style.slots}>
      <div className={style.slotsHead}>
        <strong>{total ? t(countKey("slots.total", total), { n: total }) : t("slots.empty")}</strong>
        <button type="button" className={style.solid} onClick={openMaker}>
          {t("slots.make")}
        </button>
      </div>
      {groups.map((group) => (
        <div key={group.key} className={style.slotGroup}>
          {group.label && <span className={style.slotGroupLabel}>{group.label}</span>}
          <div className={style.slotList}>
            {group.slots.map((slot) => (
              <span key={slot.key} className={`${style.slot} ${slot.left ? "" : style.slotFull}`}>
                {slot.label}
                {(slot.total > 1 || !slot.left) && <small>{slot.left ? `${slot.total - slot.left}/${slot.total}` : t("seat.full")}</small>}
              </span>
            ))}
          </div>
        </div>
      ))}
      {makingFor && <SlotMaker form={{ _id: makingFor, fields }} onClose={() => setMakingFor(null)} onMade={() => load(makingFor)} />}
    </div>
  );
};

export default SignupSlots;
