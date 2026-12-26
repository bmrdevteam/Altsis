/** 폴더와 파일의 목록·그림 보기. 폴더 화면과 검색 결과가 함께 쓴다. */
import { DragEvent, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TDriveFound, TDriveItem, TDriveSort } from "types/drive";
import DriveIcon from "./DriveIcon";
import DriveMenu, { TMenuEntry } from "./DriveMenu";
import { amountText, firstOrder, TDrivePrefs, whenText } from "./driveView";
import Marked from "./Marked";
import style from "./drive.module.scss";

/** 자료를 끌 때 쓰는 표시. 컴퓨터에서 끌어온 파일과 구별한다. */
export const DRAG_TYPE = "application/x-altsis-drive";

type Props = {
  items: TDriveItem[];
  view: TDrivePrefs["view"];
  onOpen: (item: TDriveItem) => void;
  entriesOf: (item: TDriveItem) => TMenuEntry[];
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
  /** 정보를 연 자료 */
  current?: string;
  /** 정렬할 수 있는 목록이면 */
  prefs?: TDrivePrefs;
  onSort?: (sort: TDriveSort, order: TDrivePrefs["order"]) => void;
  /** 이름 아래에 적는 위치(검색 결과) */
  placeOf?: (item: TDriveItem) => string;
  /** 찾은 말. 이름과 찾은 글에서 도드라지게 한다 */
  q?: string;
  /** 그림 보기의 작은 그림(id → 주소) */
  thumbs?: Record<string, string>;
  /** 자료를 폴더 위에 끌어다 놓았을 때 */
  onDropInto?: (ids: string[], folder: string) => void;
};

const DriveList = ({ items, view, onOpen, entriesOf, selected, onSelect, current, prefs, onSort, placeOf, q = "", thumbs, onDropInto }: Props) => {
  const [over, setOver] = useState("");
  const selecting = selected.size > 0;
  const allOn = items.length > 0 && items.every(({ id }) => selected.has(id));

  const dragOf = (item: TDriveItem) => {
    if (!onDropInto) return {};
    return {
      draggable: item.can.change,
      onDragStart: (event: DragEvent) => {
        const ids = selected.has(item.id) ? Array.from(selected) : [item.id];
        event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
        event.dataTransfer.effectAllowed = "move";
      },
      ...(item.kind === "folder"
        ? {
            onDragOver: (event: DragEvent) => {
              if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
              event.preventDefault();
              setOver(item.id);
            },
            onDragLeave: () => setOver(""),
            onDrop: (event: DragEvent) => {
              const raw = event.dataTransfer.getData(DRAG_TYPE);
              setOver("");
              if (!raw) return;
              event.preventDefault();
              event.stopPropagation();
              const ids = (JSON.parse(raw) as string[]).filter((id) => id !== item.id);
              if (ids.length) onDropInto(ids, item.id);
            },
          }
        : {}),
    };
  };

  const heading = (sort: TDriveSort | null, label: string, className: string) => {
    if (!sort || !prefs || !onSort) return <span className={className}>{label}</span>;
    const on = prefs.sort === sort;
    const turned = prefs.order === "asc" ? "desc" : "asc";
    return (
      <span className={className}>
        <button type="button" className={style.sortButton} aria-pressed={on} onClick={() => onSort(sort, on ? turned : firstOrder(sort))}>
          {label}
          {on && <Svg type={prefs.order === "asc" ? "chevronUp" : "chevronDown"} width="16px" height="16px" />}
        </button>
      </span>
    );
  };

  const row = (item: TDriveItem) => {
    const place = placeOf?.(item);
    const { snippet } = item as Partial<TDriveFound>;
    const when = whenText(item.modifiedAt);
    const amount = amountText(item);
    const on = selected.has(item.id);
    return (
      <li
        key={item.id}
        className={[
          style.item,
          on || current === item.id ? style.itemOn : "",
          over === item.id ? style.itemOver : "",
          selecting ? style.itemSelecting : "",
          item.kind === "folder" ? style.itemFolder : "",
        ].join(" ")}
        {...dragOf(item)}
      >
        <input
          type="checkbox"
          className={style.itemCheck}
          checked={on}
          aria-label={i18n.t("boards:drive.selectAria", { name: item.name })}
          onChange={(event) => onSelect([item.id], event.target.checked)}
        />
        <button type="button" className={style.itemMain} title={item.name} onClick={() => (selecting ? onSelect([item.id], !on) : onOpen(item))}>
          {view === "grid" && item.kind === "file" ? (
            <span className={style.cover}>{thumbs?.[item.id] ? <img src={thumbs[item.id]} alt="" /> : <DriveIcon item={item} size={48} />}</span>
          ) : (
            <DriveIcon item={item} />
          )}
          <span className={style.itemText}>
            <span className={style.itemName}>
              <span>
                <Marked text={item.name} q={q} />
              </span>
              {item.coEdit && <span className={style.coEditBadge}>{i18n.t("boards:drive.coEdit.name")}</span>}
            </span>
            {snippet && (
              <span className={style.snippet}>
                <Marked text={snippet} q={q} />
              </span>
            )}
            {place && <span className={style.itemPlace}>{place}</span>}
            <span className={style.itemSub}>{[when, amount].filter(Boolean).join(" · ")}</span>
          </span>
        </button>
        <span className={style.colBy}>{item.modifiedByName}</span>
        <span className={style.colWhen}>{when}</span>
        <span className={style.colSize}>{amount}</span>
        <DriveMenu
          entries={entriesOf(item)}
          className={style.iconButton}
          label={i18n.t("boards:drive.menuAria", { name: item.name })}
          head={
            <>
              <DriveIcon item={item} />
              <span className={style.itemText}>
                <span className={style.itemName}>{item.name}</span>
                <span className={style.itemPlace}>{[when, amount].filter(Boolean).join(" · ")}</span>
              </span>
            </>
          }
        >
          <Svg type="verticalDots" width="20px" height="20px" />
        </DriveMenu>
      </li>
    );
  };

  if (view === "grid") {
    const groups = [
      { key: "folders", items: items.filter(({ kind }) => kind === "folder") },
      { key: "files", items: items.filter(({ kind }) => kind === "file") },
    ] as const;
    return (
      <>
        {groups
          .filter((group) => group.items.length)
          .map((group) => (
            <section key={group.key} aria-label={i18n.t(`boards:drive.${group.key}`)}>
              <h4 className={style.gridTitle}>{i18n.t(`boards:drive.${group.key}`)}</h4>
              <ul className={style.grid}>{group.items.map(row)}</ul>
            </section>
          ))}
      </>
    );
  }
  return (
    <div className={style.table}>
      <div className={style.tableHead}>
        <input
          type="checkbox"
          className={style.itemCheck}
          checked={allOn}
          aria-label={i18n.t("boards:drive.selectAll")}
          onChange={(event) => onSelect(items.map(({ id }) => id), event.target.checked)}
        />
        {heading(prefs ? "name" : null, i18n.t(placeOf ? "boards:drive.colNamePlace" : "boards:drive.colName"), style.colName)}
        {heading(null, i18n.t("boards:drive.colBy"), style.colBy)}
        {heading(prefs ? "modified" : null, i18n.t("boards:drive.colWhen"), style.colWhen)}
        {heading(prefs ? "size" : null, i18n.t("boards:drive.colSize"), style.colSize)}
        <span className={style.colMenu} />
      </div>
      <ul className={style.list}>{items.map(row)}</ul>
    </div>
  );
};

export default DriveList;
