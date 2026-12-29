import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { countKey } from "i18n/countKey";
import { TAltForm, TAltFormField } from "types/altForm";
import SlotValuePicker from "./SlotValuePicker";
import { signupRuleOf } from "./signupRule";
import { missingSlots, TSlotCombo } from "./slotValues";
import board from "./altBoard.module.scss";
import style from "./signup.module.scss";

type Props = {
  form: Pick<TAltForm, "_id" | "fields">;
  onClose: () => void;
  onMade: () => void;
};

/** 「정한 자리」 만들기: 문항마다 값을 고르면 그 조합마다 빈 자리를 만든다. */
const SlotMaker = ({ form, onClose, onMade }: Props) => {
  const { t } = useTranslation("forms");
  const { AltSheetRowAPI } = useAPIv2();
  const rule = signupRuleOf(form.fields);
  const fields = form.fields.filter((field) => rule.fieldIds.includes(field._id));
  const [picked, setPicked] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(fields.map((field: TAltFormField) => [field._id, field.options?.length ? [...field.options] : []]))
  );
  const [existing, setExisting] = useState<TSlotCombo[] | null>(null);
  const [isMaking, setIsMaking] = useState(false);

  useEffect(() => {
    AltSheetRowAPI.RAltSheetRowAvailableCombinations({ query: { form: form._id } })
      .then(({ combinations }) => setExisting(combinations || []))
      .catch((err) => {
        ALERT_ERROR(err);
        onClose();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 창을 열 때 한 번만 읽는다
  }, [form._id]);

  const rows = existing ? missingSlots(fields.map((field) => ({ fieldId: field._id, values: picked[field._id] || [] })), rule.limit, existing) : [];

  const make = async () => {
    setIsMaking(true);
    try {
      await AltSheetRowAPI.CAltSheetRowsBulk({ data: { form: form._id, rows: rows.map((data) => ({ data })) } });
      onMade();
      onClose();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsMaking(false);
    }
  };

  return (
    <div className={board.trackerOverlay} onClick={onClose}>
      <div className={`${board.trackerPanel} ${style.maker}`} role="dialog" aria-modal="true" aria-label={t("slots.make")} onClick={(e) => e.stopPropagation()}>
        <div className={style.makerHead}>
          <strong>{t("slots.make")}</strong>
          <span className={style.makerActions}>
            <button type="button" className={style.plain} onClick={onClose}>
              {t("slots.cancel")}
            </button>
            <button type="button" className={style.solid} onClick={make} disabled={isMaking || rows.length === 0}>
              {isMaking ? t("slots.making") : t(countKey("slots.makeN", rows.length), { n: rows.length })}
            </button>
          </span>
        </div>
        {fields.map((field) => (
          <section key={field._id} className={style.makerField}>
            <h5>
              {field.label}
              {(picked[field._id] || []).length > 0 && <span>{(picked[field._id] || []).length}</span>}
            </h5>
            <SlotValuePicker field={field} values={picked[field._id] || []} onChange={(values) => setPicked((now) => ({ ...now, [field._id]: values }))} />
          </section>
        ))}
      </div>
    </div>
  );
};

export default SlotMaker;
