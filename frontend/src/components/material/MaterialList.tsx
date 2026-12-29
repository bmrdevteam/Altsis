/**
 * 자료 목록(#2386): 보드와 채팅에서 나에게 온 파일.
 * 보드 메인의 「자료」 탭과 채팅 「내 파일」이 함께 쓴다. 자료 탭은 내 보드와 내 채팅 전체에서 읽고 보드로 좁히며,
 * 「내 파일」은 그 채팅방에서 읽고 전체로 넓힌다.
 * 모양은 보드의 활동·문서 탭과 같은 틀(패널 머리줄, 접히는 필터, 카드 줄)을 쓴다.
 */
import i18n from "i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAppPrefix } from "hooks/useAppPrefix";
import { copyClipBoard } from "functions/functions";
import { DriveAPI } from "hooks/useDriveAPI";
import useMaterialAPI from "hooks/useMaterialAPI";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import boardStyle from "pages/boards/altBoard/altBoard.module.scss";
import { FilterCollapseToggle } from "pages/boards/CollapsibleFilterBar";
import {
  FILTER_BAR_OPEN_KEYS,
  useFilterBarOpen,
} from "pages/boards/filterBarOpen";
import { TMaterial } from "types/material";
import MaterialFilterBar from "./MaterialFilterBar";
import MaterialRow from "./MaterialRow";
import {
  KIND_OPTIONS,
  roomLabel,
  showsBoardName,
  TMaterialBoardOption,
  TMaterialHome,
  appendMaterials,
  countLabel,
  materialQuery,
  sourceLink,
  sourcePath,
} from "./materialView";
import useMaterialFilter from "./useMaterialFilter";
import style from "./materialList.module.scss";

type Props = {
  home: TMaterialHome;
  /** 출처 화면으로 옮겨 갈 때(팝업 닫기 등) */
  onLeave?: () => void;
  /** 보드로 좁힐 때 고를 보드(보드 메인) */
  boards?: TMaterialBoardOption[];
  /** 고른 조건을 주소에 담아, 다른 화면에 갔다가 뒤로 돌아와도 같은 목록이 열리게 한다 */
  remember?: boolean;
  /** 「내 자료에 저장」을 보인다(자료 드라이브가 켜져 있고 내 자료가 있는 사람) */
  canSave?: boolean;
};

const COPIED_NOTICE_MS = 1500;

const MaterialList = ({ home, onLeave, boards, remember, canSave }: Props) => {
  const { RMaterials, RMaterialFileSignedUrl, DMaterialFile } =
    useMaterialAPI();
  const { currentSchool, currentSeason } = useAuth();
  const navigate = useAppNavigate();
  const prefix = useAppPrefix();

  const {
    wide,
    setWide,
    board,
    setBoard,
    kind,
    setKind,
    search,
    setSearch,
    q,
  } = useMaterialFilter(Boolean(remember));
  /** 보드 메인: 머리줄 없이 검색·보드·종류를 늘 펼쳐 둔다. */
  const isMain = home.scope === "all";
  const [items, setItems] = useState<TMaterial[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, "saving" | "done">>({});
  const [preview, setPreview] = useState<TMaterial | null>(null);
  const { open: filterOpen, onToggle: toggleFilter } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.materials,
  );
  // 늦게 온 앞선 요청의 답이 지금 조건의 목록을 덮지 않게 한다.
  const requestRef = useRef(0);

  const homeKey = home.scope === "room" ? home.roomId : "";
  const schoolId = currentSchool?._id;
  const seasonId = currentSeason?._id;

  const load = useCallback(
    async (before?: string) => {
      const request = ++requestRef.current;
      setIsLoading(true);
      try {
        const page = await RMaterials({
          query: materialQuery({
            home,
            wide,
            board,
            kind,
            q,
            schoolId,
            seasonId,
            before,
          }),
        });
        if (request !== requestRef.current) return;
        setItems((current) =>
          before ? appendMaterials(current, page.items) : page.items,
        );
        setNextBefore(page.nextBefore);
      } catch (err) {
        if (request === requestRef.current) ALERT_ERROR(err);
      } finally {
        if (request === requestRef.current) setIsLoading(false);
      }
    },
    // home은 부모가 매번 새 객체로 줄 수 있어 homeKey로 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [home.scope, homeKey, wide, board, kind, q, schoolId, seasonId],
  );

  useEffect(() => {
    load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const leaveTo = (path: string) => {
    onLeave?.();
    navigate(path);
  };

  /** 파일 링크. view면 브라우저에서 바로 여는 주소, 아니면 내려받는 주소. */
  const signUrl = async (item: TMaterial, view: boolean) => {
    const { preSignedUrl } = await RMaterialFileSignedUrl({
      query: { id: item.id, ...(view ? { view: "true" } : {}) },
    });
    return preSignedUrl;
  };

  const openSource = (item: TMaterial) => {
    const path = sourcePath(item);
    if (path) leaveTo(path);
  };

  const hide = async (item: TMaterial) => {
    if (!window.confirm(i18n.t("common:ui.material.deleteConfirm"))) return;
    try {
      await DMaterialFile({ query: { id: item.id } });
      setItems((current) => current.filter((it) => it.id !== item.id));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  /** 사본을 내 자료 맨 위에 둔다. */
  const saveToMine = async (item: TMaterial) => {
    const mark = (state?: "saving" | "done") =>
      setSaved(({ [item.id]: _, ...rest }) =>
        state ? { ...rest, [item.id]: state } : rest,
      );
    mark("saving");
    try {
      await DriveAPI.CImport(item.id);
      mark("done");
    } catch (err) {
      mark();
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (!copiedId) return undefined;
    const timer = window.setTimeout(() => setCopiedId(null), COPIED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const copyLink = async (item: TMaterial) => {
    const link = sourceLink(item, window.location.origin, prefix);
    if (!link) return;
    const result = await copyClipBoard(link);
    if (typeof result === "string") setCopiedId(item.id);
    else ALERT_ERROR(result);
  };

  const canOpenSource = (item: TMaterial) => Boolean(sourcePath(item));
  const withBoardName = showsBoardName(home, { wide, board });
  // 주소로 좁혀 들어온 보드가 고를 목록에 없어도(다른 학기의 보드 등) 무엇으로 좁혔는지는 보이게 한다.
  const boardOptions =
    board && !(boards || []).some((option) => option.id === board)
      ? [
          ...(boards || []),
          {
            id: board,
            name:
              items[0]?.source.boardName ||
              i18n.t("common:ui.material.home.board"),
          },
        ]
      : boards || [];

  return (
    <div className={boardStyle.formList}>
      <section
        className={isMain ? style.main : boardStyle.formSectionPanel}
        aria-label={i18n.t("common:ui.material.title")}
      >
        {!isMain && (
          <div className={boardStyle.formSectionHeaderStatic}>
            <div className={boardStyle.formSectionHeaderMain}>
              <h3 className={boardStyle.formSectionTitle}>
                {i18n.t("common:ui.material.title")}
              </h3>
              <span className={boardStyle.formSectionCount}>
                {countLabel(items.length, Boolean(nextBefore))}
              </span>
            </div>
            <div
              className={style.scope}
              role="group"
              aria-label={i18n.t("common:ui.material.scopeAria")}
            >
              {[false, true].map((all) => (
                <button
                  key={String(all)}
                  type="button"
                  className={`${style.scopeOption} ${
                    wide === all ? style.scopeOptionOn : ""
                  }`}
                  aria-pressed={wide === all}
                  onClick={() => setWide(all)}
                >
                  {all ? i18n.t("common:ui.material.all") : roomLabel()}
                </button>
              ))}
            </div>
            <div className={boardStyle.formListToolbar}>
              <FilterCollapseToggle
                open={filterOpen}
                onToggle={toggleFilter}
                className={boardStyle.formCardIconBtn}
                activeClassName={boardStyle.formCardIconBtnActive}
                iconSize="20px"
              />
            </div>
          </div>
        )}

        <div className={isMain ? undefined : boardStyle.formSectionBody}>
          <MaterialFilterBar
            open={isMain || filterOpen}
            boards={isMain ? boardOptions : undefined}
            board={board}
            onBoardChange={setBoard}
            keyword={search}
            onKeywordChange={setSearch}
            kinds={KIND_OPTIONS}
            kind={KIND_OPTIONS.includes(kind) ? kind : "all"}
            onKindChange={setKind}
          />
          {items.length === 0 ? (
            <div className={boardStyle.emptyState} role="status">
              {isLoading
                ? i18n.t("common:ui.material.loading")
                : i18n.t("common:ui.material.none")}
            </div>
          ) : (
            <div className={boardStyle.formCardList}>
              {items.map((item) => (
                <MaterialRow
                  key={item.id}
                  item={item}
                  wide={withBoardName}
                  copied={copiedId === item.id}
                  onOpen={() => setPreview(item)}
                  onOpenSource={
                    canOpenSource(item) ? () => openSource(item) : undefined
                  }
                  onCopyLink={
                    sourcePath(item) ? () => copyLink(item) : undefined
                  }
                  saved={saved[item.id]}
                  onSave={canSave ? () => saveToMine(item) : undefined}
                  onHide={item.mine ? () => hide(item) : undefined}
                />
              ))}
            </div>
          )}
          {nextBefore && items.length > 0 && (
            <button
              type="button"
              className={style.more}
              disabled={isLoading}
              onClick={() => load(nextBefore)}
            >
              {i18n.t("common:ui.material.more")}
            </button>
          )}
        </div>
      </section>

      <span className={style.srOnly} role="status">
        {copiedId ? i18n.t("common:ui.material.copied") : ""}
      </span>
      <FilePreviewModal
        file={
          preview
            ? {
                originalName: preview.name,
                key: preview.id,
                mimeType: preview.mimeType,
                size: preview.size,
              }
            : null
        }
        signUrl={preview ? (view) => signUrl(preview, view) : undefined}
        onClose={() => setPreview(null)}
      />
    </div>
  );
};

export default MaterialList;
