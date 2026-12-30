/** 한 일을 잠깐 알리는 줄. 되돌릴 수 있는 일이면 「실행 취소」가 함께 나온다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import style from "./drive.module.scss";

const NOTICE_MS = 6000;
export type TNotice = { text: string; undo?: () => void };

const useDriveNotice = () => {
  const [notice, notify] = useState<TNotice | null>(null);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => notify(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const noticeLayer = (
    <div className={style.noticeHost} role="status">
      {notice && (
        <div className={style.notice}>
          {notice.text}
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo?.();
                notify(null);
              }}
            >
              {i18n.t("boards:drive.undo")}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return { notify, noticeLayer };
};

export default useDriveNotice;
