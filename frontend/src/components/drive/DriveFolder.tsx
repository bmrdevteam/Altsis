/**
 * 폴더 하나의 화면: 길·검색·업로드·보기 방식, 목록, 여러 개 선택, 정보 칸.
 * 보드 메인의 자료 탭과 보드 안의 자료 탭이 함께 쓴다.
 */
import { DragEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import { DriveAPI, TSchoolScope } from "hooks/useDriveAPI";
import { TDriveFound, TDriveItem, TDriveSort, TDriveSpace, TDriveSpaceDetail } from "types/drive";
import DriveEmpty from "./DriveEmpty";
import DriveInfo from "./DriveInfo";
import DriveList, { DRAG_TYPE } from "./DriveList";
import DriveMenu from "./DriveMenu";
import DriveSearch, { foundPlace } from "./DriveSearch";
import { MY_SPACE, readPrefs, spaceName, storePrefs, TDrivePlace, TDrivePrefs } from "./driveView";
import useDriveActions from "./useDriveActions";
import { TDriveCreate } from "./useDriveCreate";
import useDriveFolder from "./useDriveFolder";
import useNarrow from "./useNarrow";
import style from "./drive.module.scss";

type Props = {
  space: string;
  folder: string;
  /** 정보를 연 자료 id */
  info: string;
  go: (place: Partial<TDrivePlace>, options?: { replace?: boolean }) => void;
  spaces: TDriveSpace[];
  scope: TSchoolScope;
  create: TDriveCreate;
  version: number;
  changed: () => void;
  /** 보드 안의 탭: 검색을 이 보드로만 하고, 「새로 만들기」를 머리줄에 둔다 */
  inBoard?: boolean;
};

const SEARCH_DELAY_MS = 300;
const NONE: Set<string> = new Set();
const SORTS: TDriveSort[] = ["modified", "name", "size"];

const DriveFolder = ({ space, folder, info, go, spaces, scope, create, version, changed, inBoard }: Props) => {
  const narrow = useNarrow();
  const [prefs, setPrefs] = useState(readPrefs);
  const { data, state, reload, more } = useDriveFolder(space, folder, prefs);
  const [detail, setDetail] = useState<TDriveSpaceDetail | null>(null);
  const [selected, setSelected] = useState(NONE);
  const [preview, setPreview] = useState<TDriveItem | null>(null);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [everywhere, setEverywhere] = useState(false);
  const [found, setFound] = useState<TDriveFound[]>([]);
  const [dragging, setDragging] = useState(false);
  const here = spaces.find(({ id }) => id === space);
  const canWrite = data?.space.canWrite ?? here?.canWrite ?? false;
  const name = here || data ? spaceName((here ?? data?.space) as TDriveSpace) : "";

  useEffect(() => {
    if (version) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 바뀐 때만. 자리·정렬이 바뀌면 useDriveFolder가 읽는다
  }, [version]);

  useEffect(() => {
    if (space === MY_SPACE) {
      setDetail(null);
      return undefined;
    }
    let live = true;
    DriveAPI.RSpace(space, scope.season)
      .then((next) => live && setDetail(next))
      .catch(() => live && setDetail(null));
    return () => {
      live = false;
    };
  }, [space, scope.season]);

  // 자리를 옮기면 고른 것과 검색을 비운다.
  useEffect(() => {
    setSelected(NONE);
    setText("");
    setQ("");
  }, [space, folder]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(text.trim());
      setSelected(NONE);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const changePrefs = (next: Partial<TDrivePrefs>) => {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    storePrefs(merged);
  };
  const select = useCallback(
    (ids: string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    [],
  );
  const open = (item: TDriveItem) =>
    item.kind === "folder" ? go({ drive: item.space, folder: item.id }) : setPreview(item);

  const searching = Boolean(q);
  const actions = useDriveActions({
    spaces,
    onChanged: () => {
      setSelected(NONE);
      changed();
    },
    onOpen: open,
    onInfo: (item) => go({ drive: space, folder, item: item.id }, { replace: true }),
    onSelect: (item) => select([item.id], true),
    onGoTo: searching ? (item) => go({ drive: item.space, folder: item.parent ?? "", item: item.id }) : undefined,
  });

  const shown: TDriveItem[] = searching ? found : (data?.items ?? []);
  const picked = useMemo(() => shown.filter(({ id }) => selected.has(id)), [shown, selected]);
  const allMine = picked.every(({ can }) => can.change);

  const dropInto = (ids: string[], parent: string | null) => actions.place("move", ids, { space, parent });
  /** 길의 폴더 위에도 끌어다 놓을 수 있다. */
  const pathDrop = (parent: string | null) => ({
    onDragOver: (event: DragEvent) => {
      if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
    },
    onDrop: (event: DragEvent) => {
      const raw = event.dataTransfer.getData(DRAG_TYPE);
      if (raw) dropInto(JSON.parse(raw), parent);
    },
  });

  const hasFiles = (event: DragEvent) => canWrite && !searching && event.dataTransfer.types.includes("Files");
  const dropZone = {
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      setDragging(false);
      if (!hasFiles(event)) return;
      event.preventDefault();
      create.drop(event.dataTransfer);
    },
  };

  const list = (items: TDriveItem[], extra: Partial<Parameters<typeof DriveList>[0]>) => (
    <DriveList
      items={items}
      view={prefs.view}
      onOpen={open}
      entriesOf={actions.entriesOf}
      selected={selected}
      onSelect={select}
      current={info}
      {...extra}
    />
  );

  const path = data?.path ?? [];
  const last = path[path.length - 1];
  const title = searching ? i18n.t("boards:drive.results") : last?.name ?? (inBoard ? i18n.t("boards:tab.materials") : name);

  const header = picked.length ? (
    <header className={style.head}>
      <button type="button" className={style.iconButton} aria-label={i18n.t("boards:drive.selectClear")} onClick={() => setSelected(NONE)}>
        <Svg type="x" width="20px" height="20px" />
      </button>
      <strong className={style.selectedCount} role="status">
        {i18n.t(`boards:${countKey("drive.selected", picked.length)}`, { n: picked.length })}
      </strong>
      <div className={style.headTools}>
        {allMine && <ToolButton icon="folder" label={i18n.t("boards:drive.menu.move")} onClick={() => actions.move(picked)} />}
        {actions.canCopy && <ToolButton icon="copy" label={i18n.t("boards:drive.menu.copy")} onClick={() => actions.copy(picked)} />}
        {picked.some(({ kind }) => kind === "file") && (
          <ToolButton icon="download" label={i18n.t("boards:drive.menu.download")} onClick={() => actions.download(picked)} />
        )}
        {allMine && <ToolButton icon="trash" label={i18n.t("boards:drive.menu.trash")} onClick={() => actions.trash(picked)} danger />}
      </div>
    </header>
  ) : (
    <header className={style.head}>
      <nav className={style.path} aria-label={i18n.t("boards:drive.info.place")}>
        {!searching && last && (
          <>
            <button type="button" onClick={() => go({ drive: space })} {...pathDrop(null)}>
              {name}
            </button>
            {path.slice(0, -1).map((step) => (
              <span key={step.id}>
                <i aria-hidden>›</i>
                <button type="button" onClick={() => go({ drive: space, folder: step.id })} {...pathDrop(step.id)}>
                  {step.name}
                </button>
              </span>
            ))}
            <i aria-hidden>›</i>
          </>
        )}
        <h3 className={style.title}>{title}</h3>
        {detail?.readers != null && !searching && (
          <span className={style.readers}>
            {i18n.t(`boards:${countKey("drive.readers", detail.readers)}`, { n: detail.readers })}
          </span>
        )}
      </nav>
      <div className={style.headTools}>
        <label className={style.search}>
          <Svg type="search" width="18px" height="18px" />
          <input
            type="search"
            value={text}
            placeholder={inBoard ? i18n.t("boards:drive.searchHere") : i18n.t("boards:drive.search", { where: name })}
            aria-label={inBoard ? i18n.t("boards:drive.searchHere") : i18n.t("boards:drive.search", { where: name })}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        {!narrow && canWrite && (
          <button type="button" className={style.button} onClick={create.upload}>
            <Svg type="upload" width="18px" height="18px" />
            {i18n.t("boards:drive.upload")}
          </button>
        )}
        {!narrow && inBoard && create.entries.length > 0 && (
          <DriveMenu entries={create.entries} className={style.buttonMain}>
            <Svg type="plus" width="18px" height="18px" />
            {i18n.t("boards:drive.create")}
          </DriveMenu>
        )}
        <div className={style.viewToggle} role="group" aria-label={i18n.t("boards:drive.viewAria")}>
          {(["list", "grid"] as const).map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={prefs.view === view}
              aria-label={i18n.t(view === "list" ? "boards:drive.viewList" : "boards:drive.viewGrid")}
              onClick={() => changePrefs({ view })}
            >
              <Svg type={view} width="18px" height="18px" />
            </button>
          ))}
        </div>
      </div>
    </header>
  );

  /** 표 머리가 없는 화면(휴대폰·그림 보기)의 정렬 */
  const sortSelect = !searching && Boolean(shown.length) && (narrow || prefs.view === "grid") && (
    <select
      className={style.sortSelect}
      aria-label={i18n.t("boards:drive.sortAria")}
      value={prefs.sort}
      onChange={(event) => {
        const sort = event.target.value as TDriveSort;
        changePrefs({ sort, order: sort === "name" ? "asc" : "desc" });
      }}
    >
      {SORTS.map((sort) => (
        <option key={sort} value={sort}>
          {i18n.t(`boards:drive.sort.${sort}`)}
        </option>
      ))}
    </select>
  );

  const emptyNote = () => {
    if (folder) return <DriveEmpty title={i18n.t("boards:drive.emptyFolder")} />;
    const key = !canWrite ? "emptyRead" : space === MY_SPACE ? "emptyMine" : "emptyBoard";
    return (
      <DriveEmpty title={i18n.t("boards:drive.empty")} desc={i18n.t(`boards:drive.${key}`)}>
        {canWrite && (
          <button type="button" className={style.button} onClick={create.upload}>
            <Svg type="upload" width="18px" height="18px" />
            {i18n.t("boards:drive.uploadFiles")}
          </button>
        )}
      </DriveEmpty>
    );
  };

  const body = (): ReactNode => {
    if (searching) {
      return (
        <>
          {!inBoard && (
            <div className={style.chips} role="group" aria-label={i18n.t("boards:drive.scopeAria")}>
              {[false, true].map((all) => (
                <button key={String(all)} type="button" className={style.chip} aria-pressed={everywhere === all} onClick={() => setEverywhere(all)}>
                  {all ? i18n.t("boards:drive.scopeAll") : name}
                </button>
              ))}
            </div>
          )}
          <DriveSearch q={q} space={everywhere && !inBoard ? undefined : space} scope={scope} version={version} onFound={setFound}>
            {(items) => list(items, { placeOf: (item) => foundPlace(item as TDriveFound) })}
          </DriveSearch>
        </>
      );
    }
    if (state === "gone") {
      return (
        <DriveEmpty icon="file" title={i18n.t("boards:drive.noAccess")} desc={i18n.t("boards:drive.noAccessDesc")}>
          <button type="button" className={style.button} onClick={() => go({}, { replace: true })}>
            {i18n.t("boards:drive.goMine")}
          </button>
        </DriveEmpty>
      );
    }
    if (state === "failed" && !data) {
      return (
        <DriveEmpty icon="file" title={i18n.t("boards:drive.loadFailed")}>
          <button type="button" className={style.button} onClick={reload}>
            {i18n.t("boards:drive.retryLoad")}
          </button>
        </DriveEmpty>
      );
    }
    if (!data) {
      return (
        <p className={style.note} role="status">
          {i18n.t("boards:drive.loading")}
        </p>
      );
    }
    if (!data.items.length) return emptyNote();
    return (
      <>
        {list(data.items, {
          prefs,
          onSort: (sort, order) => changePrefs({ sort, order }),
          onDropInto: canWrite ? dropInto : undefined,
        })}
        {data.nextCursor && (
          <button type="button" className={style.more} onClick={more}>
            {i18n.t("boards:drive.more")}
          </button>
        )}
      </>
    );
  };

  return (
    <div className={style.folder} {...dropZone}>
      {header}
      {sortSelect}
      <div className={style.body}>
        <div className={style.main}>{body()}</div>
        {info && (
          <DriveInfo
            key={info}
            id={info}
            version={version}
            detail={detail}
            onOpen={open}
            onDownload={(item) => actions.download([item])}
            onClose={() => go({ drive: space, folder }, { replace: true })}
          />
        )}
      </div>
      {dragging && (
        <div className={style.drop} aria-hidden>
          <Svg type="upload" width="40px" height="40px" />
          <strong>{i18n.t("boards:drive.dropTitle", { where: last?.name ?? name })}</strong>
          <span>{i18n.t("boards:drive.dropDesc")}</span>
        </div>
      )}
      {narrow && create.entries.length > 0 && !picked.length && (
        <DriveMenu entries={create.entries} className={style.fab} label={i18n.t("boards:drive.create")}>
          <Svg type="plus" width="28px" height="28px" />
        </DriveMenu>
      )}
      <FilePreviewModal
        file={preview ? { originalName: preview.name, key: preview.id, size: preview.size } : null}
        signUrl={preview ? (view) => DriveAPI.RSignedUrl(preview.id, view) : undefined}
        onClose={() => setPreview(null)}
      />
      {actions.layer}
    </div>
  );
};

const ToolButton = ({ icon, label, onClick, danger }: { icon: string; label: string; onClick: () => void; danger?: boolean }) => (
  <button type="button" className={`${style.button} ${style.toolButton} ${danger ? style.danger : ""}`} onClick={onClick} aria-label={label}>
    <Svg type={icon} width="18px" height="18px" />
    <span>{label}</span>
  </button>
);

export default DriveFolder;
