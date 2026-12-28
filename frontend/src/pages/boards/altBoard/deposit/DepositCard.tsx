import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import type { TDepositAccount } from "types/altForm";
import { isTouchDevice } from "utils/touchInput";
import { amountText, bankName, payApps } from "./depositAccount";
import style from "./deposit.module.scss";

const COPIED_MS = 2000;

type Props = {
  value: TDepositAccount;
  /** 아직 낼 금액이 정해지지 않아 누를 수 없음 */
  idle?: boolean;
};

/** 받는 계좌. 누르면 복사하고, 휴대폰이면 이어서 송금 앱을 고르게 한다. */
const DepositCard = ({ value, idle = false }: Props) => {
  const { t } = useTranslation("forms");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [picking, setPicking] = useState(false);
  const apps = payApps(value);

  useEffect(() => {
    if (!copied || picking) return undefined;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied, picking]);

  if (!value.account) return null;

  const press = async () => {
    try {
      await navigator.clipboard.writeText(value.account);
      setCopied("yes");
    } catch (err) {
      console.error("deposit account copy failed", err);
      setCopied("failed");
    }
    if (isTouchDevice() && apps.length > 0) setPicking(true);
  };

  const message = copied && t(copied === "yes" ? "deposit.copied" : "deposit.copyFailed");

  return (
    <>
      <button type="button" className={style.card} onClick={press} disabled={idle}>
        {value.amount ? <strong className={style.amount}>{amountText(value.amount)}</strong> : null}
        <span className={style.line}>
          <span className={style.account}>
            {bankName(value.bank)} {value.account}
          </span>
          {!idle && (
            <span className={style.state} role="status">
              {message || t("deposit.copy")}
            </span>
          )}
        </span>
        {value.holder && <span className={style.holder}>{value.holder}</span>}
      </button>
      {picking && (
        <Popup title={message || t("deposit.label")} setState={setPicking} closeBtn style={{ maxWidth: "360px", width: "100%" }}>
          <div className={style.apps}>
            {apps.map((app) => (
              <a key={app.id} className={style.app} href={app.url} onClick={() => setPicking(false)}>
                {t(`deposit.app.${app.id}`)}
              </a>
            ))}
            <button type="button" className={style.app} onClick={() => setPicking(false)}>
              {t("deposit.app.other")}
              <span className={style.paste}>{t("deposit.paste")}</span>
            </button>
          </div>
        </Popup>
      )}
    </>
  );
};

export default DepositCard;
