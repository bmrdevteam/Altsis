import { useTranslation } from "react-i18next";
import type { TDepositAccount } from "types/altForm";
import { BANK_CODES, bankName, parseAmount } from "./depositAccount";
import style from "./deposit.module.scss";

type Props = {
  value?: TDepositAccount;
  onChange: (value: TDepositAccount) => void;
};

/** 양식을 만드는 사람이 적는 받는 계좌 */
const DepositSettings = ({ value = { bank: "", account: "", holder: "" }, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const patch = (part: Partial<TDepositAccount>) => onChange({ ...value, ...part });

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
      <label className={style.row}>
        <span>{t("deposit.amountLabel")}</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          placeholder={t("deposit.amountEmpty")}
          value={value.amount ? value.amount.toLocaleString("en-US") : ""}
          onChange={(e) => patch({ amount: parseAmount(e.target.value) })}
        />
      </label>
    </div>
  );
};

export default DepositSettings;
