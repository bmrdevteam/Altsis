/** 쓰는 화면 위의 「지출 품의 · 3학년 실험 재료」: 이어 쓴 앞 응답을 보이고, 다른 응답으로 바꾼다. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { formatDate } from "i18n/format";
import type { TCarriedFrom, TCarryItem } from "types/activityLink";
import type { TOpenActivity } from "./openActivity";
import style from "./carry.module.scss";

type Props = {
  sources: string[];
  items: TCarryItem[];
  from?: TCarriedFrom;
  editable: boolean;
  onPick: (item: TCarryItem) => void;
  onOpen: (formId: string, opening: TOpenActivity) => void;
};

const CarryCard = ({ sources, items, from, editable, onPick, onOpen }: Props) => {
  const { t } = useTranslation("forms");
  const [isPicking, setIsPicking] = useState(false);
  const canPick = editable && items.length > 0;
  if (!from && !canPick) return null;
  return (
    <div className={style.card}>
      <span className={style.icon} aria-hidden="true">
        <Svg type="docs" width="18px" height="18px" />
      </span>
      <span className={style.names}>
        <small>{from?.formTitle ?? sources.join(", ")}</small>
        {from && <b>{from.title}</b>}
      </span>
      {from && (
        <Button type="ghost" onClick={() => onOpen(from.form, { mode: "responses", row: from.row })}>
          {t("carry.open")}
        </Button>
      )}
      {canPick && (
        <Button type="ghost" onClick={() => setIsPicking(true)}>
          {t(from ? "carry.change" : "carry.pick")}
        </Button>
      )}
      {isPicking && (
        <Popup setState={setIsPicking} closeBtn contentScroll title={sources.join(", ")} style={{ width: "480px", maxWidth: "100%" }}>
          <div className={style.list}>
            {items.map((item) => (
              <button
                key={item.row}
                type="button"
                aria-pressed={item.row === from?.row}
                onClick={() => {
                  setIsPicking(false);
                  onPick(item);
                }}
              >
                <b>{item.title || item.formTitle}</b>
                <small>
                  {formatDate(item.at)}
                  {item.made && ` · ${t("carry.used")}`}
                </small>
              </button>
            ))}
          </div>
        </Popup>
      )}
    </div>
  );
};

export default CarryCard;
