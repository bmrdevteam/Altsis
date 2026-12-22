/**
 * 자료 목록(#2386): 내가 낸 응답, 나에게 온 파일, 내 Alter 결과물.
 * 보드 「자료」 탭과 채팅 「내 파일」이 함께 쓰고, 범위(여기 / 전체)만 바꾼다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import { useAlterOptional } from "contexts/alterContext";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAppPrefix } from "hooks/useAppPrefix";
import { copyClipBoard } from "functions/functions";
import useMaterialAPI from "hooks/useMaterialAPI";
import useResponseExport from "pages/boards/altBoard/useResponseExport";
import { TMaterial } from "types/material";
import {
  HOME_LABELS,
  KIND_LABELS,
  TKindFilter,
  TMaterialHome,
  appendMaterials,
  formatDate,
  formatSize,
  kindOptions,
  materialQuery,
  sourceLabel,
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

  const download = async (item: TMaterial) => {
    try {
      const { preSignedUrl } = await RMaterialFileSignedUrl({
        query: { id: item.id },
      });
      window.open(preSignedUrl, "_blank", "noopener");
    } catch (err) {
      ALERT_ERROR(err);
    }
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
    return item.kind === "file" ? download(item) : openSource(item);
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
    <section className={style.wrap} aria-label="자료">
      <div className={style.toolbar}>
        <div className={style.segment} role="group" aria-label="범위">
          <button
            type="button"
            className={!wide ? style.on : ""}
            aria-pressed={!wide}
            onClick={() => setWide(false)}
          >
            {HOME_LABELS[home.scope]}
          </button>
          <button
            type="button"
            className={wide ? style.on : ""}
            aria-pressed={wide}
            onClick={() => setWide(true)}
          >
            전체
          </button>
        </div>
        {kinds.length > 0 && (
          <div className={style.kinds} role="group" aria-label="종류">
            {kinds.map((option) => {
              const active = (kinds.includes(kind) ? kind : "all") === option;
              return (
                <button
                  key={option}
                  type="button"
                  className={`${style.chip} ${active ? style.on : ""}`}
                  aria-pressed={active}
                  onClick={() => setKind(option)}
                >
                  {KIND_LABELS[option]}
                </button>
              );
            })}
          </div>
        )}
        <label className={style.search}>
          <Svg type="search" width="16px" height="16px" />
          <input
            type="search"
            value={search}
            placeholder="검색"
            aria-label="자료 검색"
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className={style.empty} role="status">
          {isLoading ? "불러오는 중..." : "자료가 없습니다"}
        </div>
      ) : (
        <ul className={style.list}>
          {shown.map((item) => (
            <li key={item.id} className={style.row}>
              <span className={`${style.kind} ${style[item.kind]}`}>
                {KIND_LABELS[item.kind]}
              </span>
              <button
                type="button"
                className={style.name}
                title={item.name}
                onClick={() => open(item)}
              >
                {item.name}
              </button>
              {!picking && canOpenSource(item) ? (
                <button
                  type="button"
                  className={style.source}
                  onClick={() => openSource(item)}
                >
                  {sourceLabel(item, wide)}
                </button>
              ) : (
                <span className={style.source}>{sourceLabel(item, wide)}</span>
              )}
              <span className={style.person}>{item.person}</span>
              <span className={style.date}>
                {formatDate(item.date, item.kind === "response")}
              </span>
              <span className={style.size}>{formatSize(item.size)}</span>
              <span className={style.actions}>
                {!picking && sourcePath(item) && (
                  <button
                    type="button"
                    className={style.iconBtn}
                    title={copiedId === item.id ? "복사됨" : "링크 복사"}
                    aria-label={`${item.name} 링크 복사`}
                    onClick={() => copyLink(item)}
                  >
                    <Svg
                      type={copiedId === item.id ? "check" : "link"}
                      width="16px"
                      height="16px"
                    />
                  </button>
                )}
                {!picking && item.source.type === "form" && (
                  <button
                    type="button"
                    className={style.iconBtn}
                    title="내보내기"
                    aria-label={`${item.name} 내보내기`}
                    onClick={() => exportFile(item)}
                  >
                    <Svg type="download" width="16px" height="16px" />
                  </button>
                )}
                {!picking && item.mine && (
                  <button
                    type="button"
                    className={`${style.iconBtn} ${style.danger}`}
                    title="삭제"
                    aria-label={`${item.name} 삭제`}
                    onClick={() => hide(item)}
                  >
                    <Svg type="trash" width="16px" height="16px" />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <span className={style.srOnly} role="status">
        {copiedId ? "링크를 복사했습니다" : ""}
      </span>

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
    </section>
  );
};

export default MaterialList;
