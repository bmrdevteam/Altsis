/** 표의 쪽 넘기기: 앞뒤 화살표, 쪽 번호, 한 쪽에 보일 줄 수 */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import style from "./tablePager.module.scss";

type Props = {
  pageIndex: number;
  /** 줄이 없으면 0 */
  pageCount: number;
  /** 한 쪽의 줄 수. 0이면 모두 */
  pageBy: number;
  hidden?: boolean;
  onPage: (pageIndex: number) => void;
  onPageBy: (pageBy: number) => void;
};

/** 친 글 → 갈 쪽. 마지막 쪽을 넘으면 방금 친 숫자로 간다(「1」 뒤에 「2」를 치면 12가 아니라 2쪽). */
export const typedPage = (text: string, pageCount: number): number => {
  const typed = parseInt(text, 10) || 1;
  const page = typed > pageCount ? parseInt(text.slice(-1), 10) || 1 : typed;
  return Math.min(Math.max(page, 1), Math.max(pageCount, 1));
};

const TablePager = ({ pageIndex, pageCount, pageBy, hidden, onPage, onPageBy }: Props) => (
  <div className={style.pager} data-pager="" hidden={hidden}>
    <button
      type="button"
      className={style.arrow}
      aria-label={i18n.t("common:ui.table.prevPage")}
      disabled={pageIndex <= 1}
      onClick={() => onPage(pageIndex - 1)}
    >
      <Svg type="chevronLeft" width="20px" height="20px" />
    </button>
    <input
      className={style.number}
      inputMode="numeric"
      aria-label={i18n.t("common:ui.table.page")}
      value={pageIndex}
      onChange={(e) => onPage(typedPage(e.target.value, pageCount))}
    />
    /<span className={style.count}>{pageCount}</span>
    <button
      type="button"
      className={style.arrow}
      aria-label={i18n.t("common:ui.table.nextPage")}
      disabled={pageIndex >= pageCount}
      onClick={() => onPage(pageIndex + 1)}
    >
      <Svg type="chevronRight" width="20px" height="20px" />
    </button>
    <select
      className={style.page_by}
      aria-label={i18n.t("common:ui.table.pageBy")}
      value={pageBy}
      onChange={(e) => onPageBy(Number(e.target.value))}
    >
      <option value="0">{i18n.t("common:ui.table.viewAll")}</option>
      <option value="10">{i18n.t("common:ui.table.view10")}</option>
      <option value="50">{i18n.t("common:ui.table.view50")}</option>
      <option value="100">{i18n.t("common:ui.table.view100")}</option>
      <option value="200">{i18n.t("common:ui.table.view200")}</option>
    </select>
  </div>
);

export default TablePager;
