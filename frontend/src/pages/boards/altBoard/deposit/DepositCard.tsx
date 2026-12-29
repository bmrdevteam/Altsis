import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TDepositAccount } from "types/altForm";
import FormIcon from "../FormIcon";
import { accountLine, amountText, bankName, shareText } from "./depositAccount";
import style from "./deposit.module.scss";

const NOTICE_MS = 2000;

type Props = {
  /** 문항 이름. 공유하는 글의 첫머리가 된다. */
  label: string;
  value: TDepositAccount;
  /** 아직 낼 금액이 정해지지 않아 누를 수 없음 */
  idle?: boolean;
};

const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";
/** 공유 창을 그냥 닫은 것 */
const isCancel = (err: unknown) => err instanceof Error && err.name === "AbortError";

/** 받는 계좌. 누르면 복사하고, 「공유」는 기기의 공유 창을 연다. 화면을 떠나지 않아 쓰던 응답이 남는다. */
const DepositCard = ({ label, value, idle = false }: Props) => {
  const { t } = useTranslation("forms");
  const [notice, setNotice] = useState<"copied" | "copyFailed" | "shareFailed" | null>(null);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!value.account) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(accountLine(value));
      setNotice("copied");
    } catch (err) {
      console.error("deposit account copy failed", err);
      setNotice("copyFailed");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ text: shareText(label, value) });
    } catch (err) {
      if (isCancel(err)) return;
      console.error("deposit account share failed", err);
      setNotice("shareFailed");
    }
  };

  const actions = !idle && (
    <div className={style.actions}>
      <button type="button" className={style.action} onClick={copy}>
        {notice !== "copied" && <FormIcon name="content_copy" size={16} />}
        <span role="status">{notice ? t(`deposit.${notice}`) : t("deposit.copy")}</span>
      </button>
      {canShare() && (
        <button type="button" className={style.action} onClick={share}>
          <FormIcon name="ios_share" size={16} />
          {t("deposit.share")}
        </button>
      )}
    </div>
  );

  return (
    <div className={style.card} data-idle={idle || undefined}>
      {value.amount ? (
        <div className={style.top}>
          <strong className={style.amount}>{amountText(value.amount)}</strong>
          {actions}
        </div>
      ) : null}
      <button type="button" className={style.account} onClick={copy} disabled={idle}>
        <span className={style.number}>
          {bankName(value.bank)} {value.account}
        </span>
        {value.holder && <span className={style.holder}>{value.holder}</span>}
      </button>
      {!value.amount && actions}
    </div>
  );
};

export default DepositCard;
