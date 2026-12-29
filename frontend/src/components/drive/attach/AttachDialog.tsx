/** 자료에서 첨부: 내 자료·보드 자료·받은 파일에서 고른 파일의 사본을 글·채팅·양식에 붙인다. */
import { ReactNode, useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { messageFromError } from "hooks/_message";
import { BOARDS, MY_SPACE, RECEIVED, spaceName } from "../driveView";
import DriveDialog, { DialogButtons } from "../DriveDialog";
import useDriveSpaces from "../useDriveSpaces";
import style from "../drive.module.scss";
import AttachFolder from "./AttachFolder";
import AttachReceived from "./AttachReceived";
import { readPicks, TAttachPick } from "./attachFiles";

export type TAttachWish = {
  /** 이 화면의 보드. 있으면 그 보드의 자료를 먼저 보인다 */
  boardId?: string;
  /** 고를 수 있는 수(없으면 제한 없음) */
  max?: number;
  /** 고를 수 있는 이름인가(그림만 받는 칸 등) */
  accepts?: (name: string) => boolean;
  onFiles: (files: File[]) => void;
};
type Props = TAttachWish & { onClose: () => void };

const SEARCH_DELAY_MS = 300;

const AttachDialog = ({ boardId = "", max, accepts, onFiles, onClose }: Props) => {
  const { spaces, scope } = useDriveSpaces(boardId);
  const [chosen, setTab] = useState("");
  const [picks, setPicks] = useState<TAttachPick[]>([]);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(text.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const here = spaces?.find(({ id }) => id === boardId);
  const hasMine = spaces?.some(({ id }) => id === MY_SPACE);
  const tabs = [
    ...(hasMine ? [{ id: MY_SPACE, name: i18n.t("boards:drive.mine") }] : []),
    ...(here ? [{ id: here.id, name: spaceName(here) }] : []),
    { id: BOARDS, name: i18n.t("boards:drive.boards") },
    { id: RECEIVED, name: i18n.t("boards:drive.received") },
  ];
  const tab = chosen || here?.id || tabs[0].id;

  const toggle = (pick: TAttachPick) => {
    setError("");
    setPicks((current) => {
      if (current.some(({ id }) => id === pick.id)) return current.filter(({ id }) => id !== pick.id);
      return max === 1 ? [pick] : [...current, pick];
    });
  };
  const picking = {
    q,
    isOn: (id: string) => picks.some((pick) => pick.id === id),
    canPick: (pick: TAttachPick) => (accepts?.(pick.name) ?? true) && (max === undefined || max === 1 || picks.length < max),
    onToggle: toggle,
  };

  const attach = async () => {
    setBusy(true);
    setError("");
    try {
      const files = await readPicks(picks);
      onClose();
      onFiles(files);
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  };

  const body = (): ReactNode => {
    if (!spaces) {
      return (
        <p className={style.note} role="status">
          {i18n.t("boards:drive.loading")}
        </p>
      );
    }
    if (tab === RECEIVED) return <AttachReceived scope={scope} picking={picking} />;
    return <AttachFolder key={tab} start={tab} spaces={spaces} scope={scope} picking={picking} />;
  };

  return (
    <DriveDialog
      wide
      title={i18n.t("boards:drive.attach.title")}
      onClose={onClose}
      footer={
        <DialogButtons
          go={
            busy
              ? i18n.t("boards:drive.attach.reading")
              : picks.length
                ? i18n.t(`boards:${countKey("drive.attach.go", picks.length)}`, { n: picks.length })
                : i18n.t("boards:drive.attach.goNone")
          }
          onGo={attach}
          onCancel={onClose}
          disabled={busy || !picks.length}
        />
      }
    >
      <div className={style.attachHead}>
        <div className={style.chips} role="group" aria-label={i18n.t("boards:drive.navAria")}>
          {tabs.map(({ id, name }) => (
            <button key={id} type="button" className={style.chip} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {name}
            </button>
          ))}
        </div>
        <label className={style.search}>
          <Svg type="search" width="18px" height="18px" />
          <input
            type="search"
            value={text}
            aria-label={i18n.t("boards:drive.attach.search")}
            placeholder={i18n.t("boards:drive.attach.search")}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      </div>
      <div className={style.attachList}>{body()}</div>
      <p className={error ? style.error : style.note} role={error ? "alert" : undefined}>
        {error || i18n.t("boards:drive.attach.note")}
      </p>
    </DriveDialog>
  );
};

export default AttachDialog;
