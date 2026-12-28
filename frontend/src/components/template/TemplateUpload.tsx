/**
 * @file 템플릿 파일 올리기(#2804): 파일 여럿을 차례로 올리고, 파일마다의 결과(넣음 · 건너뜀 · 실패)를 보여 준다.
 *  - useTemplateUpload: 올리기와 그 결과. 이름 검사에 걸린 파일은 찾은 것을 보여 주고, 「그대로 진행」을 누르면 다시 보낸다.
 *  - UploadButton: 「올리기」 단추(파일 고르기).
 *  - FileResult: 한 줄 요약과 파일마다의 줄. 기본 템플릿을 넣은 결과도 같은 모양으로 그린다.
 * 본문 검사는 서버가 한다. 범위(scope)를 주지 않으면 서버가 정한다(소유자는 「전체」, 그 밖은 「나만」).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TFileRow, TTemplateScope } from "types/template";
import NameCheckList, { nameCheckOf } from "./NameCheck";
import {
  fileRowNote,
  fileSummary,
  isTitleInUse,
  readJsonFile,
} from "./templateFiles";
import style from "./template.module.scss";

/** 올린 파일 한 줄. data는 이름 검사 뒤 다시 보낼 때 쓴다 */
type TUploadRow = TFileRow & { data?: unknown };

export const useTemplateUpload = ({
  scope,
  onAdded,
}: {
  scope?: TTemplateScope;
  /** 하나라도 들어갔을 때(목록을 다시 읽는다) */
  onAdded: () => void;
}) => {
  const TemplateAPI = useTemplateAPI();
  /** null이면 아직 올린 적이 없다 */
  const [rows, setRows] = useState<TUploadRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  /** 파일 하나를 보내고 그 줄을 돌려준다. 던지지 않는다 */
  const send = useCallback(
    async (row: TUploadRow, acceptNameCheck?: boolean): Promise<TUploadRow> => {
      try {
        await TemplateAPI.CTemplateFile({
          data: { file: row.data, scope, acceptNameCheck },
        });
        return { key: row.key, name: row.name, status: "done" };
      } catch (err) {
        const check = nameCheckOf(err);
        if (check) return { ...row, status: "check", check };
        return {
          key: row.key,
          name: row.name,
          status: isTitleInUse(err) ? "skipped" : "failed",
        };
      }
    },
    [TemplateAPI, scope],
  );

  /** 고른 파일들을 차례로 올린다(같은 이름이 겹칠 때 먼저 올린 것이 들어간다) */
  const upload = useCallback(
    async (files: File[]) => {
      if (busy || files.length === 0) return;
      setBusy(true);
      const done: TUploadRow[] = [];
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const row = { key: `${index}:${file.name}`, name: file.name };
        try {
          done.push(
            await send({
              ...row,
              status: "failed",
              data: await readJsonFile(file),
            }),
          );
        } catch (err) {
          // JSON으로 읽지 못한 파일
          done.push({ ...row, status: "failed" });
        }
        if (!alive.current) return;
        setRows([...done]);
      }
      setBusy(false);
      if (done.some((row) => row.status === "done")) onAdded();
    },
    [busy, send, onAdded],
  );

  /** 이름 검사에 멈춘 파일을 그대로 올린다 */
  const proceed = useCallback(
    async (row: TUploadRow) => {
      if (busy) return;
      setBusy(true);
      const next = await send(row, true);
      if (!alive.current) return;
      setRows((prev) =>
        (prev || []).map((one) => (one.key === row.key ? next : one)),
      );
      setBusy(false);
      if (next.status === "done") onAdded();
    },
    [busy, send, onAdded],
  );

  return { rows, busy, upload, proceed, clear: () => setRows(null) };
};

/** 「올리기」: JSON 파일 여럿을 고른다 */
export const UploadButton = ({
  busy,
  disabled,
  onFiles,
}: {
  busy: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) => {
  const { t } = useTranslation("common");
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={style.outlineBtn}
        disabled={busy || disabled}
        onClick={() => input.current?.click()}
      >
        {busy ? t("template.uploading") : t("template.upload")}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        aria-label={t("template.upload")}
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          // 같은 파일을 다시 골라도 올라가게 비운다
          e.target.value = "";
          onFiles(files);
        }}
      />
    </>
  );
};

const NOTE_CLASS: Record<string, string> = {
  done: style.packNoteAdd,
  failed: style.packNoteFailed,
};

/** 사람이 볼 것이 있는 줄: 실패했거나 이름 검사에 멈췄다 */
const needsLook = (row: TFileRow) =>
  row.status === "failed" || row.status === "check";

/**
 * 결과: 한 줄 요약. 볼 것이 있는 줄만 바로 보이고, 들어간 것과 건너뛴 것은 펼쳐야 나온다.
 * 기본 템플릿을 다시 넣으면 건너뛴 것이 수십 줄이라, 다 늘어놓으면 목록이 화면 밖으로 밀린다.
 */
export const FileResult = ({
  rows,
  busy = false,
  onProceed,
  onClose,
}: {
  rows: TFileRow[];
  busy?: boolean;
  onProceed?: (row: TFileRow) => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const failed = rows.some((row) => row.status === "failed");
  const folds = rows.some((row) => !needsLook(row));
  const shown = open ? rows : rows.filter(needsLook);
  const summary = fileSummary(rows);
  return (
    <div className={style.packPane}>
      <div
        className={`${style.resultHead} ${failed ? style.resultHeadFailed : ""}`}
      >
        <span
          className={`${style.packSummary} ${failed ? style.packSummaryFailed : ""}`}
          role={failed ? "alert" : "status"}
        >
          {summary}
        </span>
        {folds && (
          <button
            type="button"
            className={`${style.textBtn} ${style.iconBtn}`}
            aria-expanded={open}
            aria-label={summary}
            onClick={() => setOpen(!open)}
          >
            <Svg
              type={open ? "chevronUp" : "chevronDown"}
              width="20px"
              height="20px"
            />
          </button>
        )}
        <button
          type="button"
          className={`${style.textBtn} ${style.iconBtn}`}
          aria-label={t("template.close")}
          onClick={onClose}
        >
          <Svg type="x" width="20px" height="20px" />
        </button>
      </div>
      {shown.length > 0 && (
        <ul className={style.rows}>
          {shown.map((row) => (
            <li key={row.key}>
              <div className={style.row}>
                <span className={style.rowLabel}>{row.name}</span>
                <span
                  className={`${style.rowMeta} ${NOTE_CLASS[row.status] ?? ""}`}
                >
                  {fileRowNote(row.status, row.action)}
                </span>
                {row.status === "check" && onProceed && (
                  <span className={style.rowActions}>
                    <button
                      type="button"
                      className={style.outlineBtn}
                      disabled={busy}
                      onClick={() => onProceed(row)}
                    >
                      {t("template.nameCheck.proceed")}
                    </button>
                  </span>
                )}
              </div>
              {row.status === "check" && row.check && (
                <NameCheckList check={row.check} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
