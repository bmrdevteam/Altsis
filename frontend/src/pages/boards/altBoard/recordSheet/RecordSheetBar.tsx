import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import type { TRangeStats } from "./sheetCells";
import type { TSaveStatus } from "./sheetSaveQueue";
import SheetIcon from "./SheetIcon";
import style from "./recordSheet.module.scss";

type Props = {
  /** 고른 칸의 이름(항목 이름과 줄 번호) */
  address: string;
  text: string;
  locked: boolean;
  onText: (text: string) => void;
  stats: TRangeStats;
  status: TSaveStatus;
  onRetry: () => void;
  conflictCount: number;
  onConflictSeen: () => void;
  invalidCount: number;
  onInvalid: () => void;
  frozen: boolean;
  onFrozen: () => void;
  onUndo: () => void;
  onRedo: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
};

/** 시트 위의 한 줄: 되돌리기, 고른 칸의 내용, 합계, 저장 상태 */
const RecordSheetBar = (props: Props) => {
  const { address, text, locked, stats, status } = props;
  const { t } = useTranslation("forms");
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [address, text]);

  // 여러 줄 글은 한 줄 입력 칸에서 줄바꿈을 잃으므로 칸이나 옆의 응답에서 고친다
  const readOnly = locked || text.includes("\n");
  const commit = () => {
    if (draft !== null && draft !== text) props.onText(draft);
    setDraft(null);
  };

  return (
    <div className={style.bar} role="toolbar" aria-label={t("sheet.grid.tools")}>
      <button type="button" className={style.iconBtn} title={t("sheet.grid.undo")} aria-label={t("sheet.grid.undo")} onClick={props.onUndo}>
        <SheetIcon name="undo" />
      </button>
      <button type="button" className={style.iconBtn} title={t("sheet.grid.redo")} aria-label={t("sheet.grid.redo")} onClick={props.onRedo}>
        <SheetIcon name="redo" />
      </button>
      <button type="button" className={style.textBtn} aria-pressed={props.frozen} onClick={props.onFrozen}>
        {t("sheet.grid.freeze")}
      </button>
      <span className={style.address} title={address}>{address}</span>
      <input
        className={style.content}
        aria-label={t("sheet.grid.content")}
        value={draft ?? text}
        readOnly={readOnly}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
      {stats.count > 1 && (
        <span className={style.stats}>
          <span>{t("sheet.grid.count", { n: stats.count })}</span>
          {stats.sum !== null && <span>{t("sheet.grid.sum", { n: stats.sum })}</span>}
          {stats.average !== null && <span>{t("sheet.grid.average", { n: stats.average })}</span>}
        </span>
      )}
      {props.conflictCount > 0 && (
        <button type="button" className={style.warn} title={t("sheet.grid.conflictHint")} onClick={props.onConflictSeen}>
          {t("sheet.grid.conflict", { n: props.conflictCount })}
        </button>
      )}
      {props.invalidCount > 0 && (
        <button type="button" className={style.warn} title={t("sheet.grid.invalidHint")} onClick={props.onInvalid}>
          {t("sheet.grid.invalid", { n: props.invalidCount })}
        </button>
      )}
      {status === "error" ? (
        <button type="button" className={style.warn} title={t("sheet.grid.retry")} onClick={props.onRetry}>
          {t("sheet.grid.status.error")}
        </button>
      ) : (
        <span className={style.status} role="status">{t(`sheet.grid.status.${status}`)}</span>
      )}
      <button type="button" className={style.textBtn} aria-pressed={props.panelOpen} onClick={props.onTogglePanel}>
        <Svg type="article" width="16px" height="16px" />
        {t("sheet.grid.panel")}
      </button>
    </div>
  );
};

export default RecordSheetBar;
