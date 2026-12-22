/**
 * 자료 목록(#2386): 내가 낸 응답, 나에게 온 파일, 내 Alter 결과물.
 * 보드 「자료」 탭과 채팅 「내 파일」이 함께 쓰고, 범위(여기 / 전체)만 바꾼다.
 * 모양은 보드의 활동·문서 탭과 같은 틀(패널 머리줄, 접히는 필터, 카드 줄)을 쓴다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAlterOptional } from "contexts/alterContext";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAppPrefix } from "hooks/useAppPrefix";
import { copyClipBoard } from "functions/functions";
import useMaterialAPI from "hooks/useMaterialAPI";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import useResponseExport from "pages/boards/altBoard/useResponseExport";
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
  HOME_LABELS,
  TKindFilter,
  TMaterialHome,
  appendMaterials,
  countLabel,
  kindOptions,
  materialQuery,
  sourceLink,
  sourcePath,
} from "./materialView";
import style from "./materialList.module.scss";

type Props = {
  home: TMaterialHome;
  /** 출처 화면으로 옮겨 갈 때(팝업 닫기 등) */
  onLeave?: () => void;
  /**
   * 고르기 모드: 내가 낸 활동 응답만 보여 주고, 누르면 열지 않고 이 함수로 넘긴다
   * (다른 응답으로 불러오기, pages/boards/altBoard/useImportResponse).
   */
  onPick?: (item: TMaterial) => void;
};

const SEARCH_DELAY_MS = 300;
const COPIED_NOTICE_MS = 1500;

const MaterialList = ({ home, onLeave, onPick }: Props) => {
  const { RMaterials, RMaterialFileSignedUrl, DMaterialFile } =
    useMaterialAPI();
  const { currentSchool, currentSeason } = useAuth();
  const alter = useAlterOptional();
  const navigate = useAppNavigate();
  const prefix = useAppPrefix();
  const { exportResponse } = useResponseExport();

  const [wide, setWide] = useState(false);
  const [kind, setKind] = useState<TKindFilter>("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TMaterial[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<TMaterial | null>(null);
  const { open: filterOpen, onToggle: toggleFilter } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.materials,
    false,
  );
  // 늦게 온 앞선 요청의 답이 지금 조건의 목록을 덮지 않게 한다.
  const requestRef = useRef(0);

  const homeKey = home.scope === "board" ? home.boardId : home.roomId;
  const picking = Boolean(onPick);
  const askedKind: TKindFilter = picking ? "response" : kind;
  const schoolId = currentSchool?._id;
  const seasonId = currentSeason?._id;

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (before?: string) => {
      const request = ++requestRef.current;
      setIsLoading(true);
      try {
        const page = await RMaterials({
          query: materialQuery({
            home,
            wide,
            kind: askedKind,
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
    [home.scope, homeKey, wide, askedKind, q, schoolId, seasonId],
  );

  useEffect(() => {
    load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const kinds = picking ? [] : kindOptions(home, wide);
  // 가져올 수 있는 것은 활동 응답뿐이다(글 설문 응답은 칸 구조가 다르다).
  const shown = picking
    ? items.filter((item) => item.source.type === "form")
    : items;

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
    if (item.source.type === "alter" && item.source.conversationId) {
      onLeave?.();
      alter?.openAlterConversation(item.source.conversationId);
      return;
    }
    const path = sourcePath(item);
    if (path) leaveTo(path);
  };

  const open = (item: TMaterial) => {
    if (onPick) return onPick(item);
    // 파일은 내려받기 전에 내용을 먼저 보여 준다. 응답과 Alter 초안은 그 화면을 연다.
    return item.kind === "file" ? setPreview(item) : openSource(item);
  };

  const hide = async (item: TMaterial) => {
    if (!window.confirm("이 파일을 삭제하시겠습니까?")) return;
    try {
      await DMaterialFile({ query: { id: item.id } });
      setItems((current) => current.filter((it) => it.id !== item.id));
    } catch (err) {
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

  /** 내 활동 응답을 파일로 내보낸다(다른 학원에서 불러오기). */
  const exportFile = async (item: TMaterial) => {
    const { rowId, formId } = item.source;
    if (!rowId || !formId) return;
    try {
      await exportResponse(rowId, formId);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const canOpenSource = (item: TMaterial) =>
    item.source.type === "alter"
      ? Boolean(alter && item.source.conversationId)
      : Boolean(sourcePath(item));

  return (
    <div className={boardStyle.formList}>
      <section className={boardStyle.formSectionPanel} aria-label="자료">
        <div className={boardStyle.formSectionHeaderStatic}>
          <div className={boardStyle.formSectionHeaderMain}>
            <h3 className={boardStyle.formSectionTitle}>자료</h3>
            <span className={boardStyle.formSectionCount}>
              {countLabel(shown.length, Boolean(nextBefore))}
            </span>
          </div>
          <div className={boardStyle.formSectionStats}>
            <select
              className={style.scope}
              aria-label="범위"
              value={wide ? "all" : "home"}
              onChange={(e) => setWide(e.target.value === "all")}
            >
              <option value="home">{HOME_LABELS[home.scope]}</option>
              <option value="all">전체</option>
            </select>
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

        <div className={boardStyle.formSectionBody}>
          <MaterialFilterBar
            open={filterOpen}
            keyword={search}
            onKeywordChange={setSearch}
            kinds={kinds}
            kind={kinds.includes(kind) ? kind : "all"}
            onKindChange={setKind}
          />
          {shown.length === 0 ? (
            <div className={boardStyle.emptyState} role="status">
              {isLoading ? "불러오는 중..." : "자료가 없습니다"}
            </div>
          ) : (
            <div className={boardStyle.formCardList}>
              {shown.map((item) => (
                <MaterialRow
                  key={item.id}
                  item={item}
                  wide={wide}
                  picking={picking}
                  copied={copiedId === item.id}
                  onOpen={() => open(item)}
                  onOpenSource={
                    canOpenSource(item) ? () => openSource(item) : undefined
                  }
                  onCopyLink={
                    sourcePath(item) ? () => copyLink(item) : undefined
                  }
                  onExport={
                    item.source.type === "form"
                      ? () => exportFile(item)
                      : undefined
                  }
                  onHide={item.mine ? () => hide(item) : undefined}
                />
              ))}
            </div>
          )}
          {nextBefore && (shown.length > 0 || picking) && (
            <button
              type="button"
              className={style.more}
              disabled={isLoading}
              onClick={() => load(nextBefore)}
            >
              더 보기
            </button>
          )}
        </div>
      </section>

      <span className={style.srOnly} role="status">
        {copiedId ? "링크를 복사했습니다" : ""}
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
