/** 낸 응답 위의 「정산 쓰기」: 이 응답의 답을 옮겨 다음 활동을 쓴다. 이미 썼으면 그 응답을 연다. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import useActivityLinkAPI from "hooks/useActivityLinkAPI";
import type { TNextOfRow } from "types/activityLink";
import type { TOpenActivity } from "./openActivity";
import style from "./carry.module.scss";

type Props = { rowId: string; afterApproval: boolean; onOpen: (formId: string, opening: TOpenActivity) => void };

const NextCard = ({ rowId, afterApproval, onOpen }: Props) => {
  const { t } = useTranslation("forms");
  const { RActivityNext } = useActivityLinkAPI();
  const [next, setNext] = useState<TNextOfRow | null>(null);
  useEffect(() => {
    let alive = true;
    setNext(null);
    RActivityNext({ query: { row: rowId } })
      .then((result) => alive && setNext(result.next))
      .catch(() => undefined); // 못 읽으면 단추만 없다
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 응답이 바뀔 때만
  }, [rowId]);

  if (!next || (!next.ready && !next.made)) return null;
  const { form, title, label, made, madeIsDraft } = next;
  return (
    <div className={style.card}>
      <span className={style.done} aria-hidden="true">
        <Svg type="check" width="18px" height="18px" />
      </span>
      <b>{t(afterApproval ? "carry.approved" : "carry.submitted")}</b>
      {made && !madeIsDraft ? (
        <Button type="ghost" onClick={() => onOpen(form, { mode: "responses", row: made })}>
          {t("carry.see", { title })}
        </Button>
      ) : (
        <Button onClick={() => onOpen(form, made ? { mode: "drafts", row: made } : { mode: "respond", from: rowId })}>{label || t("carry.write", { title })}</Button>
      )}
    </div>
  );
};

export default NextCard;
