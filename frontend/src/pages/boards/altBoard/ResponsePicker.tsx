/**
 * 「불러오기」 창의 내용(#2386): 내 활동 응답을 찾아 고르고, 무엇이 들어갈지 미리 본 뒤 반영한다.
 * 응답마다 제목(「제목」 칸 등)을 보여 주고 제목·본문에서 찾는다(서버 services/myResponses.js).
 * 다른 학원에서 내보낸 응답 파일도 같은 미리보기를 거친다. 칸 맞추기 규칙은 importResponse.ts에 있다.
 */
import i18n from "i18n";
import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import { formatDate } from "components/material/materialView";
import mStyle from "components/material/materialList.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useMaterialAPI from "hooks/useMaterialAPI";
import { TAltForm } from "types/altForm";
import { TMyResponse } from "types/material";
import {
  ImportField,
  TImportResult,
  importPreviewLines,
  importedValues,
  mapImportedResponse,
} from "./importResponse";
import {
  RESPONSE_FILE_EXTENSION,
  RESPONSE_FILE_MAX_BYTES,
  parseResponseFile,
} from "./responseFile";
import useResponseExport from "./useResponseExport";
import boardStyle from "./altBoard.module.scss";
import style from "./importResponse.module.scss";

type Props = {
  /** 지금 쓰는 양식과 지금까지 쓴 값 */
  form: TAltForm;
  data: Record<string, unknown>;
  /** 반영할 값(칸 id → 값) */
  onApply: (values: Record<string, unknown>) => void;
};

/** 미리 보는 것 하나: 고른 응답이거나 올린 파일. */
type TCandidate = {
  /** 응답 id, 파일이면 FILE_KEY */
  key: string;
  result: TImportResult;
  /** 내보낼 수 있는 내 응답일 때만 */
  exportOf?: { rowId: string; formId: string };
};

const FILE_KEY = "file";
const SEARCH_DELAY_MS = 300;

const ResponsePicker = ({ form, data, onApply }: Props) => {
  const { AltFormAPI, AltSheetRowAPI } = useAPIv2();
  const { RMyResponses } = useMaterialAPI();
  const { exportResponse } = useResponseExport();
  const { currentSchool, currentSeason } = useAuth();

  const [wide, setWide] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TMyResponse[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  /** 미리보기를 받아 오는 중인 응답 */
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<TCandidate | null>(null);
  const [replace, setReplace] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 늦게 온 앞선 요청의 답이 지금 조건의 목록·미리보기를 덮지 않게 한다.
  const listRequest = useRef(0);
  const openRequest = useRef(0);

  const boardId = form.board;
  const schoolId = currentSchool?._id;
  const seasonId = currentSeason?._id;

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (before?: string) => {
      const request = ++listRequest.current;
      setIsLoading(true);
      try {
        const page = await RMyResponses({
          query: {
            ...(wide
              ? { scope: "all", school: schoolId, season: seasonId }
              : { scope: "board", board: boardId }),
            q: q || undefined,
            before,
          },
        });
        if (request !== listRequest.current) return;
        setItems((current) =>
          before ? [...current, ...page.items] : page.items,
        );
        setNextBefore(page.nextBefore);
      } catch (err) {
        if (request === listRequest.current) ALERT_ERROR(err);
      } finally {
        if (request === listRequest.current) setIsLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wide, boardId, schoolId, seasonId, q],
  );

  useEffect(() => {
    load();
    return () => {
      listRequest.current += 1;
    };
  }, [load]);

  const preview = (
    key: string,
    sourceFields: ImportField[],
    sourceData: Record<string, unknown> | null | undefined,
    exportOf?: TCandidate["exportOf"],
  ) => {
    setReplace(true);
    setCandidate({
      key,
      result: mapImportedResponse({
        sourceFields,
        sourceData,
        targetFields: form.fields,
        currentData: data,
      }),
      exportOf,
    });
  };

  /** 응답 줄을 고르면 그 내용을 받아 미리보기를 편다. 다시 누르면 접는다. */
  const toggle = async (item: TMyResponse) => {
    if (candidate?.key === item.id) {
      setCandidate(null);
      return;
    }
    const request = ++openRequest.current;
    setOpeningId(item.id);
    try {
      const [{ row }, { form: sourceForm }] = await Promise.all([
        AltSheetRowAPI.RAltSheetRow({ params: { _id: item.id } }),
        AltFormAPI.RAltForm({ params: { _id: item.formId } }),
      ]);
      if (request !== openRequest.current) return;
      preview(item.id, sourceForm.fields, row?.data, {
        rowId: item.id,
        formId: item.formId,
      });
    } catch (err) {
      if (request === openRequest.current) ALERT_ERROR(err);
    } finally {
      if (request === openRequest.current) setOpeningId(null);
    }
  };

  /** 다른 학원에서 내보낸 응답 파일. 남이 만든 파일일 수 있어 모양을 확인한 것만 쓴다. */
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const parsed =
      file.size <= RESPONSE_FILE_MAX_BYTES
        ? parseResponseFile(await file.text())
        : null;
    if (!parsed) {
      window.alert(i18n.t("forms:importResponse.badFile"));
      return;
    }
    openRequest.current += 1;
    setOpeningId(null);
    preview(FILE_KEY, parsed.fields, parsed.data);
  };

  const exportFile = async (exportOf: NonNullable<TCandidate["exportOf"]>) => {
    try {
      await exportResponse(exportOf.rowId, exportOf.formId);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  /** 고른 것의 미리보기: 들어갈 칸과 값, 그리고 반영. */
  const renderPreview = ({ result, exportOf }: TCandidate) => {
    const lines = importPreviewLines(result, form.fields);
    const conflictCount = lines.filter((line) => line.replaces).length;
    const shown = replace ? lines : lines.filter((line) => !line.replaces);
    const values = importedValues(result, replace);
    return (
      <div className={style.preview}>
        {lines.length === 0 ? (
          <p className={style.previewEmpty} role="status">
            {i18n.t(
              result.matched === 0
                ? "forms:importResponse.noMatch"
                : "forms:importResponse.nothing",
            )}
          </p>
        ) : (
          <dl className={style.lines}>
            {shown.map((line) => (
              <div key={line.fieldId} className={style.line}>
                <dt className={style.lineLabel}>
                  {line.label}
                  {line.replaces && (
                    <span className={style.replaces}>
                      {i18n.t("forms:importResponse.replaces")}
                    </span>
                  )}
                </dt>
                <dd className={style.lineText}>{line.text}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className={style.previewFoot}>
          {conflictCount > 0 && (
            <label className={style.replaceToggle}>
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
              />
              {i18n.t("forms:importResponse.replaceToo")}
            </label>
          )}
          <span className={style.spacer} />
          {exportOf && (
            <button
              type="button"
              className={boardStyle.reviewReuseBtn}
              onClick={() => exportFile(exportOf)}
            >
              {i18n.t("forms:importResponse.export")}
            </button>
          )}
          <button
            type="button"
            className={`${boardStyle.reviewReuseBtn} ${style.apply}`}
            disabled={Object.keys(values).length === 0}
            onClick={() => onApply(values)}
          >
            {i18n.t("forms:importResponse.apply")}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={style.picker}>
      <div className={style.pickerHead}>
        <div
          className={mStyle.scope}
          role="group"
          aria-label={i18n.t("common:ui.material.scopeAria")}
        >
          {[false, true].map((all) => (
            <button
              key={String(all)}
              type="button"
              className={`${mStyle.scopeOption} ${
                wide === all ? mStyle.scopeOptionOn : ""
              }`}
              aria-pressed={wide === all}
              onClick={() => setWide(all)}
            >
              {i18n.t(
                all
                  ? "common:ui.material.all"
                  : "common:ui.material.home.board",
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={boardStyle.reviewReuseBtn}
          onClick={() => fileInputRef.current?.click()}
        >
          {i18n.t("forms:importResponse.fromFile")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={`${RESPONSE_FILE_EXTENSION},application/json`}
          aria-label={i18n.t("forms:importResponse.fileAria")}
          hidden
          onChange={readFile}
        />
      </div>

      <label className={style.search}>
        <Svg type="search" width="18px" height="18px" />
        <input
          type="search"
          className={style.searchInput}
          placeholder={i18n.t("forms:misc.mine.search")}
          aria-label={i18n.t("forms:misc.mine.searchAria")}
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>

      {candidate?.key === FILE_KEY && (
        <div className={`${style.item} ${style.itemOpen}`}>
          <div className={style.itemHead}>
            <span className={style.itemTitle}>
              {i18n.t("forms:importResponse.fromFile")}
            </span>
          </div>
          {renderPreview(candidate)}
        </div>
      )}

      {items.length === 0 ? (
        <p className={style.previewEmpty} role="status">
          {i18n.t(
            isLoading ? "common:ui.material.loading" : "forms:misc.mine.none",
          )}
        </p>
      ) : (
        <ul className={style.rows}>
          {items.map((item) => {
            const open = candidate?.key === item.id;
            const meta = [
              item.title ? item.formTitle : "",
              wide ? item.boardName : "",
              formatDate(item.date, true),
            ].filter(Boolean);
            return (
              <li
                key={item.id}
                className={`${style.item} ${open ? style.itemOpen : ""}`}
              >
                <button
                  type="button"
                  className={style.itemHead}
                  aria-expanded={open}
                  aria-busy={openingId === item.id}
                  onClick={() => toggle(item)}
                >
                  <span className={style.itemTitle}>
                    {item.title || item.formTitle}
                  </span>
                  <span className={style.itemMeta}>{meta.join(" · ")}</span>
                </button>
                {open && candidate && renderPreview(candidate)}
              </li>
            );
          })}
        </ul>
      )}
      {nextBefore && items.length > 0 && (
        <button
          type="button"
          className={mStyle.more}
          disabled={isLoading}
          onClick={() => load(nextBefore)}
        >
          {i18n.t("common:ui.material.more")}
        </button>
      )}
    </div>
  );
};

export default ResponsePicker;
