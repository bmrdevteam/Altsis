import i18n from "i18n";
import { useMemo, useState } from "react";
import Svg from "assets/svg/Svg";
import { formatShortDate } from "i18n/format";
import { formatFileSize } from "pages/boards/altBoard/formFilePreview";
import { TAiLibraryItem } from "types/schools";
import { Chip, KindBadges, SkillBadges, toneClass } from "./LibraryChips";
import LibraryMenu, { TLibraryMenuItem } from "./LibraryMenu";
import { TLibraryChipTone, TLibraryListFilter, filterLibraryItems, kindTone, libraryFilterCounts } from "./libraryFilters";
import { extensionOf } from "./libraryFiles";
import style from "./alterLibrary.module.scss";

const FILTERS: Array<{
  id: TLibraryListFilter;
  labelKey: `pages:alterLibrary.${"filter.all" | "kind.instruction" | "kind.learning" | "vis.personal" | "vis.shared" | "vis.school"}`;
  icon: string;
  tone: TLibraryChipTone;
}> = [
  { id: "all", labelKey: "pages:alterLibrary.filter.all", icon: "list", tone: "All" },
  { id: "instruction", labelKey: "pages:alterLibrary.kind.instruction", icon: "edit", tone: "Draft" },
  { id: "learning", labelKey: "pages:alterLibrary.kind.learning", icon: "file", tone: "Optional" },
  { id: "personal", labelKey: "pages:alterLibrary.vis.personal", icon: "settings", tone: "Direct" },
  { id: "shared", labelKey: "pages:alterLibrary.vis.shared", icon: "link", tone: "Scheduled" },
  { id: "school", labelKey: "pages:alterLibrary.vis.school", icon: "school", tone: "Submitted" },
];

type Props = {
  items: TAiLibraryItem[];
  loading: boolean;
  /** 줄 오른쪽 단추. 넓은 화면은 아이콘으로, 휴대폰은 「⋯」 메뉴로 보인다. */
  actionsOf: (item: TAiLibraryItem) => TLibraryMenuItem[];
  onOpen: (item: TAiLibraryItem) => void;
  onNew: () => void;
  onUpload: () => void;
};

const LibraryList = ({ items, loading, actionsOf, onOpen, onNew, onUpload }: Props) => {
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<TLibraryListFilter>("all");
  const [menuId, setMenuId] = useState("");
  const shown = useMemo(() => filterLibraryItems(items, { keyword, filter }), [items, keyword, filter]);
  const counts = useMemo(() => libraryFilterCounts(items), [items]);
  const uploadLabel = i18n.t("pages:alterLibrary.upload");

  const body = () => {
    if (loading) return <p className={style.empty}>{i18n.t("pages:alterLibrary.loading")}</p>;
    if (!shown.length) return <p className={style.empty}>{items.length ? i18n.t("pages:alterLibrary.emptyFiltered") : i18n.t("pages:alterLibrary.emptyAll")}</p>;
    return (
      <ul className={style.list}>
        {shown.map((item) => {
          const actions = actionsOf(item);
          const changed = item.updatedAt || item.createdAt;
          return (
            <li key={item._id} className={`${style.row} ${menuId === item._id ? style.rowMenuOpen : ""}`}>
              <span className={`${style.lead} ${toneClass(kindTone(item.kind))}`} aria-hidden>
                {item.fileKey ? extensionOf(item.fileName).toUpperCase() : <Svg type={item.kind === "instruction" ? "edit" : "file"} width="21px" height="21px" />}
              </span>
              <div className={style.rowMain}>
                <button type="button" className={style.rowOpen} onClick={() => onOpen(item)}>
                  {item.title || i18n.t("pages:alterLibrary.untitledParen")}
                </button>
                <div className={style.meta}>
                  <KindBadges item={item} />
                  <SkillBadges item={item} />
                  <span>{[item.ownerName || item.ownerId, changed && formatShortDate(changed), item.fileKey && formatFileSize(item.fileSize)].filter(Boolean).join(" · ")}</span>
                </div>
              </div>
              <div className={style.rowActions}>
                {actions.map((action) => (
                  <button key={action.key} type="button" className={`${style.iconButton} ${style.onlyWide}`} title={action.label} aria-label={action.label} onClick={action.onClick}>
                    <Svg type={action.icon} width="18px" height="18px" />
                  </button>
                ))}
                <LibraryMenu className={style.onlyNarrow} items={actions} open={menuId === item._id} onOpen={(open) => setMenuId(open ? item._id : "")} />
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <div className={style.head}>
        <h2 className={style.headTitle}>{i18n.t("pages:alterLibrary.title")}</h2>
        <span className={style.count}>{shown.length}</span>
        <div className={style.actions}>
          <button type="button" className={style.button} onClick={onUpload} aria-label={uploadLabel}>
            <Svg type="upload" width="17px" height="17px" />
            <span className={style.onlyWide}>{uploadLabel}</span>
          </button>
          <button type="button" className={`${style.button} ${style.buttonMain}`} onClick={onNew}>
            <Svg type="plus" width="17px" height="17px" />
            {i18n.t("pages:alterLibrary.newItem")}
          </button>
        </div>
      </div>
      <div className={style.tools}>
        <label className={style.search}>
          <Svg type="search" width="18px" height="18px" />
          <input
            type="search"
            value={keyword}
            placeholder={i18n.t("pages:alterLibrary.searchPlaceholder")}
            aria-label={i18n.t("pages:alterLibrary.searchPlaceholder")}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </label>
        <div className={`${style.chips} ${style.filters}`} role="group" aria-label={i18n.t("pages:alterLibrary.filterLabel")}>
          {FILTERS.map((f) => (
            <Chip key={f.id} icon={f.icon} tone={f.tone} label={`${i18n.t(f.labelKey)} ${counts[f.id]}`} active={filter === f.id} onClick={() => setFilter(f.id)} />
          ))}
        </div>
      </div>
      {body()}
    </>
  );
};

export default LibraryList;
