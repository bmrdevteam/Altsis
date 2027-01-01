import i18n from "i18n";
import Svg from "assets/svg/Svg";
import style from "./table.module.scss";

export type TTableEmptyState = {
  title: string;
  description?: string;
  noResultTitle: (keyword: string) => string;
};

type Props = {
  /** 표에 찾아 둔 글 */
  keyword: string;
  colSpan: number;
  /** 화면이 정한 안내. 없으면 찾은 줄이 없을 때만 짧게 알린다 */
  state?: TTableEmptyState;
  onClear: () => void;
};

/** 보이는 줄이 없을 때의 안내 줄 */
const TableEmpty = ({ keyword, colSpan, state, onClear }: Props) => {
  if (!state && !keyword) return null;
  const description = keyword ? state && i18n.t("common:ui.table.tryOther") : state?.description;
  return (
    <tr>
      <td colSpan={colSpan} className={style.empty_state}>
        <span className={style.empty_state_icon} aria-hidden>
          <Svg type={keyword ? "search" : "description"} width="20px" height="20px" />
        </span>
        <strong className={style.empty_state_title}>
          {!keyword ? state?.title : state ? state.noResultTitle(keyword) : i18n.t("common:ui.table.noResult")}
        </strong>
        {description && <span className={style.empty_state_desc}>{description}</span>}
        {keyword && (
          <button type="button" className={style.empty_state_clear} onClick={onClear}>
            {i18n.t("common:ui.table.clearSearch")}
          </button>
        )}
      </td>
    </tr>
  );
};

export default TableEmpty;
