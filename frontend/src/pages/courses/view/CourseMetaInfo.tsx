import i18n from "i18n";
import style from "./courseMetaInfo.module.scss";

export type ConfirmedStatus = "fullyConfirmed" | "semiConfirmed" | "notConfirmed";

type MetaItem = {
  label: string;
  value: string;
};

type Props = {
  items: MetaItem[];
  confirmedStatus: ConfirmedStatus;
  onStatusClick?: () => void;
};

const statusMap: Record<
  ConfirmedStatus,
  { key: "confirmed" | "confirming" | "notConfirmed"; className: string }
> = {
  fullyConfirmed: { key: "confirmed", className: style.status_success },
  semiConfirmed: { key: "confirming", className: style.status_warning },
  notConfirmed: { key: "notConfirmed", className: style.status_error },
};

const CourseMetaInfo = ({ items, confirmedStatus, onStatusClick }: Props) => {
  const status = statusMap[confirmedStatus];

  return (
    <div className={style.meta_grid}>
      {items.map((item, i) => (
        <div className={style.meta_item} key={i}>
          <span className={style.meta_label}>{item.label}</span>
          <span className={style.meta_value}>{item.value || i18n.t("courses:c.none")}</span>
        </div>
      ))}
      <div
        className={`${style.meta_item} ${style.meta_item_status}`}
        onClick={onStatusClick}
      >
        <span className={style.meta_label}>{i18n.t("courses:c.status")}</span>
        <span className={`${style.status_badge} ${status.className}`}>
          {i18n.t(`courses:c.${status.key}`)}
        </span>
      </div>
    </div>
  );
};

export default CourseMetaInfo;
