/**
 * 폴더 하나의 화면: 길·검색·업로드·보기 방식, 목록, 여러 개 선택, 정보 칸.
 * 보드 메인의 자료 탭과 보드 안의 자료 탭이 함께 쓴다.
 */
import { DragEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import { DriveAPI, TSchoolScope } from "hooks/useDriveAPI";
import { TDriveFound, TDriveItem, TDriveSpace, TDriveSpaceDetail } from "types/drive";
import DriveEmpty from "./DriveEmpty";
import DriveHead, { SelectionHead, SortSelect } from "./DriveHead";
import DriveInfo from "./DriveInfo";
import { opensHere } from "./driveKinds";
import DriveList, { DRAG_TYPE } from "./DriveList";
import DriveMenu from "./DriveMenu";
import DriveSearch from "./DriveSearch";
import { firstOrder, MY_SPACE, placeText, readPrefs, spaceName, storePrefs, TDrivePlace, TDrivePrefs, TOpenAs } from "./driveView";
import useDriveActions from "./useDriveActions";
import { TDriveCreate } from "./useDriveCreate";
import useDriveFolder from "./useDriveFolder";
import useDriveThumbs from "./useDriveThumbs";
import useNarrow from "hooks/useNarrow";
import { isTouchDevice } from "utils/touchInput";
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
    DriveAPI.RSpace(space)
      .then((next) => live && setDetail(next))
      .catch(() => live && setDetail(null));
    return () => {
      live = false;
    };
  }, [space]);

  // 자리를 옮기면 고른 것과 검색을 비운다.
  useEffect(() => {
    setSelected(NONE);
    setText("");
    setQ("");
  }, [space, folder]);

  // 검색어가 바뀐 때만. 열자마자 돌면 그사이 고른 것이 풀린다.
  useEffect(() => {
    const next = text.trim();
    if (next === q) return undefined;
    const timer = window.setTimeout(() => {
      setQ(next);
      setSelected(NONE);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, q]);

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
  /** 파일 하나를 화면 가득 연다. 뒤의 폴더는 그대로 둔다. */
  const openFile = (item: TDriveItem, as: TOpenAs = "") => go({ drive: space, folder, item: info, open: item.id, as });
  const open = (item: TDriveItem) => {
    if (item.kind === "folder") go({ drive: item.space, folder: item.id });
    else if (opensHere(item)) openFile(item);
    else setPreview(item);
  };

  const searching = Boolean(q);
  const actions = useDriveActions({
    spaces,
    onChanged: () => {
      setSelected(NONE);
      changed();
    },
    onOpen: open,
    onOpenAs: openFile,
    onInfo: (item) => go({ drive: space, folder, item: item.id }, { replace: true }),
    onSelect: (item) => select([item.id], true),
    onGoTo: searching ? (item) => go({ drive: item.space, folder: item.parent ?? "", item: item.id }) : undefined,
  });

  const shown: TDriveItem[] = useMemo(() => (searching ? found : (data?.items ?? [])), [searching, found, data?.items]);
  const thumbs = useDriveThumbs(space, folder, prefs.view === "grid" ? data?.items : undefined);
  const picked = useMemo(() => shown.filter(({ id }) => selected.has(id)), [shown, selected]);

  const dropInto = (ids: string[], parent: string | null) => actions.place("move", ids, { space, parent }, searching ? undefined : { space, parent: folder || null });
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
      thumbs={thumbs}
      {...extra}
    />
  );

  const path = data?.path ?? [];
  const last = path[path.length - 1];
  const title = searching ? i18n.t("boards:drive.results") : last?.name ?? (inBoard ? i18n.t("boards:tab.materials") : name);

  const head = picked.length ? (
    <SelectionHead picked={picked} actions={actions} onClear={() => setSelected(NONE)} />
  ) : (
    <DriveHead
      name={name}
      title={title}
      path={searching ? [] : path}
      readers={searching ? null : (detail?.readers ?? null)}
      searchLabel={inBoard ? i18n.t("boards:drive.searchHere") : i18n.t("boards:drive.search", { where: name })}
      text={text}
      onText={setText}
      onStep={(step) => go({ drive: space, folder: step })}
      dropOn={pathDrop}
      upload={!narrow && canWrite ? create.upload : undefined}
      entries={!narrow && inBoard ? create.entries : []}
      view={prefs.view}
      onView={(view) => changePrefs({ view })}
    />
  );

  const emptyNote = () => {
    if (folder) return <DriveEmpty title={i18n.t("boards:drive.emptyFolder")} />;
    const whose = space === MY_SPACE ? "emptyMine" : "emptyBoard";
    const key = !canWrite ? "emptyRead" : isTouchDevice() ? (`${whose}Touch` as const) : whose;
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
            {(items) => list(items, { q, placeOf: (item) => placeText(item as TDriveFound) })}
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
      {head}
      {!searching && shown.length > 0 && (narrow || prefs.view === "grid") && (
        <SortSelect value={prefs.sort} onSort={(sort) => changePrefs({ sort, order: firstOrder(sort) })} />
      )}
      <div className={style.body}>
        <div className={style.main}>{body()}</div>
        {info && (
          <DriveInfo
            key={info}
            id={info}
            version={version}
            detail={detail}
            onOpen={open}
            onOpenAs={openFile}
            onChanged={changed}
            onDownload={(item) => actions.download([item])}
            canShare={actions.canShare}
            onShare={actions.share}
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
        onShare={preview && actions.canShare(preview) ? () => actions.share(preview) : undefined}
        onClose={() => setPreview(null)}
      />
      {actions.layer}
    </div>
  );
};

export default DriveFolder;
