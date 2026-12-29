import { useTranslation } from "react-i18next";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import type { TAltFormField, TDepositAccount } from "types/altForm";
import FormIcon from "../FormIcon";
import { BANK_CODES, bankName, parseAmount } from "./depositAccount";
import { addChoice, hasChoices, priceAt, removeChoice, withPrice } from "./depositChoices";
import style from "./deposit.module.scss";

type Props = {
  field: TAltFormField;
  onChange: (field: TAltFormField) => void;
  /** 보기 이름 고치기. 그 보기를 가리키는 표시 조건도 함께 바뀌어 양식 전체를 고친다. */
  onRename: (index: number, text: string) => void;
};

const digitsWithComma = (amount?: number) => (amount === undefined ? "" : amount.toLocaleString("en-US"));

/** 양식을 만드는 사람이 적는 받는 계좌와 금액 */
const DepositSettings = ({ field, onChange, onRename }: Props) => {
  const { t } = useTranslation("forms");
  const value = field.deposit ?? { bank: "", account: "", holder: "" };
  const patch = (part: Partial<TDepositAccount>) => onChange({ ...field, deposit: { ...value, ...part } });
  const choosing = hasChoices(field);

  return (
    <div className={style.settings}>
      <label className={style.row}>
        <span>{t("deposit.bankLabel")}</span>
        <select value={value.bank} onChange={(e) => patch({ bank: e.target.value })}>
          <option value="">{t("deposit.pickBank")}</option>
          {BANK_CODES.map((code) => (
            <option key={code} value={code}>
              {bankName(code)}
            </option>
          ))}
        </select>
      </label>
      <label className={style.row}>
        <span>{t("deposit.accountLabel")}</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={30}
          value={value.account}
          onChange={(e) => patch({ account: e.target.value.replace(/[^0-9-]/g, "") })}
        />
      </label>
      <label className={style.row}>
        <span>{t("deposit.holderLabel")}</span>
        <input autoComplete="off" maxLength={40} value={value.holder} onChange={(e) => patch({ holder: e.target.value })} />
      </label>
      <div className={style.row} role="group" aria-label={t("deposit.amountLabel")}>
        <span className={style.amountHead}>{t("deposit.amountLabel")}</span>
        <div className={style.prices}>
          {choosing ? (
            (field.options || []).map((option, index) => (
              <div key={index} className={style.price}>
                <input aria-label={t("deposit.choiceName", { n: index + 1 })} value={option} onChange={(e) => onRename(index, e.target.value)} />
                <input
                  className={style.priceAmount}
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={t("deposit.choiceAmount", { n: index + 1 })}
                  value={digitsWithComma(priceAt(field, index))}
                  onChange={(e) => onChange(withPrice(field, index, parseAmount(e.target.value)))}
                />
                <button type="button" className={style.remove} onClick={() => onChange(removeChoice(field, index))} aria-label={t("builder.field.removeOptionAria", { n: index + 1 })}>
                  <FormIcon name="close" size={18} />
                </button>
              </div>
            ))
          ) : (
            <input
              inputMode="numeric"
              autoComplete="off"
              aria-label={t("deposit.amountLabel")}
              placeholder={t("deposit.amountEmpty")}
              value={digitsWithComma(value.amount)}
              onChange={(e) => patch({ amount: parseAmount(e.target.value) || undefined })}
            />
          )}
          <button type="button" className={style.add} onClick={() => onChange(addChoice(field, (n) => t("builder.option", { n })))}>
            {t("builder.field.addOption")}
          </button>
        </div>
      </div>
      {choosing && (
        <div className={style.row}>
          <span>{t("deposit.many")}</span>
          <ToggleSwitch
            ariaLabel={t("deposit.many")}
            checked={field.type === "multiSelect"}
            onChange={(many) => onChange({ ...field, type: many ? "multiSelect" : "radio" })}
          />
        </div>
      )}
    </div>
  );
};

export default DepositSettings;
