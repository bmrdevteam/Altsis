/** 외부 공유: 링크를 켜고, 복사하고, 기한과 다운로드를 정하고, 끈다. 보드 문서와 드라이브 파일이 함께 쓴다. */
import { useCallback, useEffect, useMemo, useState } from "react";
import i18n from "i18n";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { useAuthMaybe } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { ShareAPI, TShare, TShareKind } from "hooks/useShareAPI";
import { formatDayWith } from "i18n/format";
import { addDays, todayKey } from "i18n/schoolTime";
// 홈페이지의 공유 창과 같은 모양을 쓴다
import frame from "pages/boards/postMode/postMode.module.scss";
import SchoolSwitch from "./SchoolSwitch";
import style from "./share.module.scss";

type Props = { kind: TShareKind; id: string; /** 내 드라이브의 파일이 어느 학교의 것으로 보일지 */ school?: string; onClose: () => void };

/** 고르기 목록의 날(오늘부터) */
const DAYS_AHEAD = [7, 30, 90];
const NO_LIMIT = "none";
const PICK = "pick";

const dayText = (key: string): string => {
  const [year, month, day] = key.split("-").map(Number);
  const sameYear = key.slice(0, 4) === todayKey().slice(0, 4);
  return i18n.t("boards:shareOut.until", { day: formatDayWith({ year, month, day }, { ...(sameYear ? {} : { year: "numeric" }), month: "long", day: "numeric" }) });
};

const UntilField = ({ until, onChange }: { until: string | null; onChange: (until: string | null) => void }) => {
  const [picking, setPicking] = useState(false);
  const label = i18n.t("boards:shareOut.limit");
  const ahead = DAYS_AHEAD.map((days) => addDays(todayKey(), days)).filter((day): day is string => Boolean(day));
  const days = (until && !ahead.includes(until) ? [until, ...ahead] : ahead).sort();

  if (picking) {
    return (
      <input
        type="date"
        className={style.field}
        aria-label={label}
        autoFocus
        min={todayKey()}
        defaultValue={until ?? ""}
        onBlur={({ target }) => {
          setPicking(false);
          if (target.value && target.value !== until && target.value >= todayKey()) onChange(target.value);
        }}
      />
    );
  }
  return (
    <select
      className={style.field}
      aria-label={label}
      value={until ?? NO_LIMIT}
      onChange={({ target }) => {
        if (target.value === PICK) setPicking(true);
        else onChange(target.value === NO_LIMIT ? null : target.value);
      }}
    >
      {days.map((day) => (
        <option key={day} value={day}>
          {dayText(day)}
        </option>
      ))}
      <option value={PICK}>{i18n.t("boards:shareOut.pickDay")}</option>
      <option value={NO_LIMIT}>{i18n.t("boards:shareOut.noLimit")}</option>
    </select>
  );
};

const ShareDialog = ({ kind, id, school, onClose }: Props) => {
  const target = useMemo(() => ({ kind, id, school }), [kind, id, school]);
  const here = useAuthMaybe()?.currentSchool;
  const isOff = Boolean(here) && here?.shareEnabled !== true;
  // 아직 읽는 중이면 null
  const [share, setShare] = useState<TShare | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = share?.link;
  const url = link ? `${window.location.origin}/share/${link.path}` : "";

  useEffect(() => {
    if (isOff) return undefined;
    let live = true;
    ShareAPI.RShare(target)
      .then((next) => live && setShare(next))
      .catch((error) => {
        if (!live) return;
        ALERT_ERROR(error);
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 여는 쪽이 그릴 때마다 새 onClose를 준다
  }, [target, isOff]);

  const change = useCallback(async (work: () => Promise<TShare>) => {
    setBusy(true);
    setCopied(false);
    try {
      setShare(await work());
    } catch (error) {
      ALERT_ERROR(error);
    } finally {
      setBusy(false);
    }
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };

  const title = i18n.t("editor:share.title");
  return (
    <Popup title={title} setState={onClose} closeBtn style={{ maxWidth: "440px", width: "100%" }}>
      <div className={frame.choices} role="dialog" aria-label={title} aria-busy={(!share && !isOff) || busy}>
        {isOff && <SchoolSwitch />}
        {share && !link && (
          <Button disabled={busy} onClick={() => change(() => ShareAPI.UShare(target))}>
            {i18n.t("editor:share.open")}
          </Button>
        )}
        {link && (
          <>
            <div className={frame.linkTools}>
              <Button type="ghost" disabled={busy} onClick={() => change(() => ShareAPI.DShare(target))}>
                {i18n.t("editor:share.close")}
              </Button>
              <Button onClick={copy}>{i18n.t(copied ? "editor:share.copied" : "editor:share.copy")}</Button>
            </div>
            <div className={frame.address}>
              <input readOnly aria-label={i18n.t("boards:shareOut.address")} value={url} onFocus={({ target: input }) => input.select()} />
            </div>
            <div className={frame.linkRow}>
              <span>{i18n.t("boards:shareOut.limit")}</span>
              <UntilField until={link.until} onChange={(until) => change(() => ShareAPI.UShare(target, { until }))} />
            </div>
            {!share?.needsDownload && (
              <div className={frame.linkRow}>
                <span>{i18n.t("boards:shareOut.download")}</span>
                <ToggleSwitch
                  large
                  checked={link.download}
                  disabled={busy}
                  ariaLabel={i18n.t("boards:shareOut.download")}
                  onChange={(download) => change(() => ShareAPI.UShare(target, { download }))}
                />
              </div>
            )}
          </>
        )}
      </div>
    </Popup>
  );
};

export default ShareDialog;
