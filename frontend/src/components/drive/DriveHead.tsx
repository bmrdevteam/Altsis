/** 폴더 화면의 머리줄: 길·검색·업로드·보기 방식, 여러 개를 골랐을 때의 할 일, 정렬 고르기. */
import { DragEvent } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { TDriveItem, TDriveSort, TDriveStep } from "types/drive";
import DriveMenu, { TMenuEntry } from "./DriveMenu";
import { TDrivePrefs } from "./driveView";
import useDriveActions from "./useDriveActions";
import style from "./drive.module.scss";

const ToolButton = ({ icon, label, onClick, danger }: { icon: string; label: string; onClick: () => void; danger?: boolean }) => (
  <button type="button" className={`${style.button} ${style.toolButton} ${danger ? style.danger : ""}`} onClick={onClick} aria-label={label}>
    <Svg type={icon} width="18px" height="18px" />
    <span>{label}</span>
  </button>
);

type SelectionProps = { picked: TDriveItem[]; actions: ReturnType<typeof useDriveActions>; onClear: () => void };

export const SelectionHead = ({ picked, actions, onClear }: SelectionProps) => {
  const canChange = picked.every(({ can }) => can.change);
  return (
    <header className={style.head}>
      <button type="button" className={style.iconButton} aria-label={i18n.t("boards:drive.selectClear")} onClick={onClear}>
        <Svg type="x" width="20px" height="20px" />
      </button>
      <strong className={style.selectedCount} role="status">
        {i18n.t(`boards:${countKey("drive.selected", picked.length)}`, { n: picked.length })}
      </strong>
      <div className={style.headTools}>
        {canChange && <ToolButton icon="folder" label={i18n.t("boards:drive.menu.move")} onClick={() => actions.move(picked)} />}
        {actions.canCopy && <ToolButton icon="copy" label={i18n.t("boards:drive.menu.copy")} onClick={() => actions.copy(picked)} />}
        {picked.some(({ kind }) => kind === "file") && (
          <ToolButton icon="download" label={i18n.t("boards:drive.menu.download")} onClick={() => actions.download(picked)} />
        )}
        {picked.length === 1 && actions.canShare(picked[0]) && (
          <ToolButton icon="globe" label={i18n.t("boards:drive.menu.share")} onClick={() => actions.share(picked[0])} />
        )}
        {canChange && <ToolButton icon="trash" label={i18n.t("boards:drive.menu.trash")} onClick={() => actions.trash(picked)} danger />}
      </div>
    </header>
  );
};

const SORTS: TDriveSort[] = ["modified", "name", "size"];

/** 표 머리가 없는 화면(휴대폰·그림 보기)의 정렬 */
export const SortSelect = ({ value, onSort }: { value: TDriveSort; onSort: (sort: TDriveSort) => void }) => (
  <select
    className={style.sortSelect}
    aria-label={i18n.t("boards:drive.sortAria")}
    value={value}
    onChange={(event) => onSort(event.target.value as TDriveSort)}
  >
    {SORTS.map((sort) => (
      <option key={sort} value={sort}>
        {i18n.t(`boards:drive.sort.${sort}`)}
      </option>
    ))}
  </select>
);

type DropHandlers = { onDragOver: (event: DragEvent) => void; onDrop: (event: DragEvent) => void };
type Props = {
  /** 자리(내 자료·보드)의 이름 */
  name: string;
  title: string;
  /** 지금 폴더까지의 길. 자리의 맨 위면 빈 배열 */
  path: TDriveStep[];
  readers: number | null;
  /** 어디를 찾는지까지 적은 이름. 칸에는 짧게 「검색」만 보인다(보드 이름이 길면 잘렸다) */
  searchLabel: string;
  text: string;
  onText: (text: string) => void;
  /** 길의 폴더로. 빈 글이면 자리의 맨 위 */
  onStep: (folder: string) => void;
  dropOn: (folder: string | null) => DropHandlers;
  upload?: () => void;
  entries: TMenuEntry[];
  view: TDrivePrefs["view"];
  onView: (view: TDrivePrefs["view"]) => void;
};

const DriveHead = ({ name, title, path, readers, searchLabel, text, onText, onStep, dropOn, upload, entries, view, onView }: Props) => (
  <header className={style.head}>
    <nav className={style.path} aria-label={i18n.t("boards:drive.info.place")}>
      {path.length > 0 && (
        <>
          <button type="button" onClick={() => onStep("")} {...dropOn(null)}>
            {name}
          </button>
          {path.slice(0, -1).map((step) => (
            <span key={step.id}>
              <i aria-hidden>›</i>
              <button type="button" onClick={() => onStep(step.id)} {...dropOn(step.id)}>
                {step.name}
              </button>
            </span>
          ))}
          <i aria-hidden>›</i>
        </>
      )}
      <h3 className={style.title}>{title}</h3>
      {readers != null && <span className={style.readers}>{i18n.t(`boards:${countKey("drive.readers", readers)}`, { n: readers })}</span>}
    </nav>
    <div className={style.headTools}>
      <label className={style.search}>
        <Svg type="search" width="18px" height="18px" />
        <input type="search" value={text} placeholder={i18n.t("boards:drive.searchShort")} aria-label={searchLabel} onChange={(event) => onText(event.target.value)} />
      </label>
      {upload && (
        <button type="button" className={style.button} onClick={upload}>
          <Svg type="upload" width="18px" height="18px" />
          {i18n.t("boards:drive.upload")}
        </button>
      )}
      {entries.length > 0 && (
        <DriveMenu entries={entries} className={style.buttonMain}>
          <Svg type="plus" width="18px" height="18px" />
          {i18n.t("boards:drive.create")}
        </DriveMenu>
      )}
      <div className={style.viewToggle} role="group" aria-label={i18n.t("boards:drive.viewAria")}>
        {(["list", "grid"] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={view === one}
            aria-label={i18n.t(one === "list" ? "boards:drive.viewList" : "boards:drive.viewGrid")}
            onClick={() => onView(one)}
          >
            <Svg type={one} width="18px" height="18px" />
          </button>
        ))}
      </div>
    </div>
  </header>
);

export default DriveHead;
