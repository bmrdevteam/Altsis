import { useTranslation } from "react-i18next";
import { countKey } from "i18n/countKey";
import style from "./signup.module.scss";

/** 얼마 남지 않았다고 알릴 자리 수. 정원이 이보다 적으면 알리지 않는다. */
const FEW_SEATS = 3;

export type TSeat = { left: number; limit: number };

/** 고르기 전에 보이는 자리 상태: 마감, 비어 있음, N자리 남음 */
const SeatBadge = ({ left, limit }: TSeat) => {
  const { t } = useTranslation("forms");
  if (left <= 0) return <span className={`${style.seat} ${style.seatFull}`}>{t("seat.full")}</span>;
  if (left === 1 && limit === 1) return <span className={style.seat}>{t("seat.free")}</span>;
  return (
    <span className={`${style.seat} ${limit > FEW_SEATS && left <= FEW_SEATS ? style.seatFew : ""}`}>
      {t(countKey("seat.left", left), { n: left })}
    </span>
  );
};

export default SeatBadge;
