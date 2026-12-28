/**
 * 자료에 하는 일(이름·이동·사본·휴지통·다운로드·링크)과 그 메뉴·창·알림. 폴더 화면과 검색 결과가 함께 쓴다.
 * 메뉴에는 그 사람이 할 수 있는 일만 담는다. 권한은 서버가 요청마다 다시 본다.
 */
import { useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { copyClipBoard } from "functions/functions";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppPrefix } from "hooks/useAppPrefix";
import { useAuthMaybe } from "contexts/authContext";
import ShareDialog from "components/share/ShareDialog";
import useCanShare from "components/share/useCanShare";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveResult, TDriveSpace, TDriveTarget } from "types/drive";
import { TMenuEntry } from "./DriveMenu";
import MoveDialog, { TPlacing } from "./MoveDialog";
import NameDialog from "./NameDialog";
import PublishDialog from "./PublishDialog";
import { canEditHere, opensHere } from "./driveKinds";
import { failureText, itemPath, MY_SPACE, TOpenAs } from "./driveView";
import style from "./drive.module.scss";

const NOTICE_MS = 6000;
type TNotice = { text: string; undo?: () => void };

const countText = (base: "drive.moved" | "drive.copied" | "drive.trashed", n: number) =>
  i18n.t(`boards:${countKey(base, n)}`, { n });

/** 브라우저의 내려받기. 여러 개면 브라우저가 놓치지 않게 하나씩 부른다. */
const downloadAll = async (items: TDriveItem[]) => {
  for (const item of items.filter(({ kind }) => kind === "file")) {
    const anchor = document.createElement("a");
    anchor.href = await DriveAPI.RSignedUrl(item.id);
    anchor.download = item.name;
    anchor.rel = "noopener noreferrer";
    anchor.click();
    await new Promise((resolve) => {
      window.setTimeout(resolve, 300);
    });
  }
};

/** 모두 한 자리에 있으면 그 자리 */
const homeOf = ([first, ...rest]: TDriveItem[]): TDriveTarget | undefined =>
  first && rest.every(({ space, parent }) => space === first.space && parent === first.parent) ? { space: first.space, parent: first.parent } : undefined;

type Args = {
  /** 고를 수 있는 자리(내 자료 먼저) */
  spaces: TDriveSpace[];
  onChanged: () => void;
  onOpen: (item: TDriveItem) => void;
  /** 파일을 고치는 화면이나 버전 기록으로 연다 */
  onOpenAs: (item: TDriveItem, as: TOpenAs) => void;
  onInfo: (item: TDriveItem) => void;
  onSelect: (item: TDriveItem) => void;
  /** 검색 결과에서만: 있는 폴더 열기 */
  onGoTo?: (item: TDriveItem) => void;
};

const useDriveActions = ({ spaces, onChanged, onOpen, onOpenAs, onInfo, onSelect, onGoTo }: Args) => {
  const prefix = useAppPrefix();
  const [renaming, setRenaming] = useState<TDriveItem | null>(null);
  const [placing, setPlacing] = useState<{ how: TPlacing; items: TDriveItem[] } | null>(null);
  const [publishing, setPublishing] = useState<TDriveItem | null>(null);
  const [sharing, setSharing] = useState<TDriveItem | null>(null);
  const canShare = useCanShare();
  const school = useAuthMaybe()?.currentSchool?._id;
  const [notice, setNotice] = useState<TNotice | null>(null);
  const hasMine = spaces.some(({ id }) => id === MY_SPACE);
  const writable = spaces.filter(({ type, canWrite }) => type === "board" && canWrite);
  const canCopy = spaces.some(({ canWrite }) => canWrite);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** 여러 개를 다루고 결과를 알린다. 일부만 되어도 목록은 새로 읽는다. */
  const run = async (work: () => Promise<TDriveResult[]>, done: (ok: TDriveResult[]) => TNotice) => {
    try {
      const results = await work();
      const ok = results.filter((result) => result.ok);
      if (ok.length) setNotice(done(ok));
      onChanged();
      const failure = failureText(results);
      if (failure) alert(failure);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const restore = (ids: string[]) =>
    run(
      () => DriveAPI.URestore(ids),
      () => ({ text: i18n.t("boards:drive.bin.restored") }),
    );

  /** @param from 옮기기 전에 모두 있던 자리. 같은 드라이브 안에서 옮긴 것만 되돌릴 수 있다. */
  const place = (how: TPlacing, ids: string[], to: TDriveTarget, from?: TDriveTarget): Promise<void> =>
    run(
      () => (how === "move" ? DriveAPI.UMove(ids, to) : DriveAPI.CCopy(ids, to)),
      (ok) => ({
        text: countText(how === "move" ? "drive.moved" : "drive.copied", ok.length),
        ...(how === "move" &&
          from?.space === to.space && {
            undo: () =>
              place(
                "move",
                ok.map(({ id }) => id),
                from,
              ),
          }),
      }),
    );

  const trash = (items: TDriveItem[]) => {
    const shared = items.some(({ space }) => space !== MY_SPACE);
    const question =
      items.length === 1
        ? i18n.t("boards:drive.trashConfirm", { name: items[0].name })
        : i18n.t(`boards:${countKey("drive.trashConfirmMany", items.length)}`, { n: items.length });
    if (shared && !window.confirm(question)) return;
    run(
      () => DriveAPI.UTrash(items.map(({ id }) => id)),
      (ok) => ({ text: countText("drive.trashed", ok.length), undo: () => restore(ok.map(({ id }) => id)) }),
    );
  };

  const saveToMine = (item: TDriveItem) =>
    run(
      () => DriveAPI.CCopy([item.id], { space: MY_SPACE, parent: null }),
      () => ({ text: i18n.t("boards:drive.saved") }),
    );

  const copyLink = async (item: TDriveItem) => {
    const result = await copyClipBoard(`${window.location.origin}${prefix}${itemPath(item.id)}`);
    if (typeof result === "string") setNotice({ text: i18n.t("boards:drive.linkCopied") });
    else ALERT_ERROR(result);
  };

  const download = (items: TDriveItem[]) => downloadAll(items).catch(ALERT_ERROR);
  const move = (items: TDriveItem[]) => setPlacing({ how: "move", items });
  const copy = (items: TDriveItem[]) => setPlacing({ how: "copy", items });

  const entriesOf = (item: TDriveItem): TMenuEntry[] => {
    const entry = (key: "open" | "edit" | "versions" | "goTo" | "select" | "rename" | "move" | "copy" | "download" | "save" | "link" | "share" | "publish" | "info" | "trash", icon: string, act: () => void, when = true, danger = false) =>
      when ? [{ key, icon, label: i18n.t(`boards:drive.menu.${key}`), run: act, danger }] : [];
    const isFile = item.kind === "file";
    const mine = item.space === MY_SPACE;
    return [
      ...entry("open", "linkExternal", () => onOpen(item)),
      ...entry("edit", "edit", () => onOpenAs(item, "edit"), canEditHere(item)),
      ...entry("goTo", "folder", () => onGoTo?.(item), Boolean(onGoTo)),
      ...entry("select", "check", () => onSelect(item)),
      ...entry("rename", "text", () => setRenaming(item), item.can.change),
      ...entry("move", "folder", () => move([item]), item.can.change),
      ...entry("copy", "copy", () => copy([item]), canCopy),
      ...entry("download", "download", () => download([item]), isFile),
      ...entry("save", "save", () => saveToMine(item), !mine && hasMine),
      ...entry("link", "link", () => copyLink(item), !mine),
      ...entry("share", "globe", () => setSharing(item), isFile && item.can.change && canShare),
      ...entry("publish", "postAdd", () => setPublishing(item), opensHere(item) && writable.length > 0),
      ...entry("versions", "history", () => onOpenAs(item, "versions"), isFile && item.can.edit),
      ...entry("info", "infoCircle", () => onInfo(item)),
      ...entry("trash", "trash", () => trash([item]), item.can.change, true),
    ];
  };

  const layer = (
    <>
      {renaming && (
        <NameDialog
          title={i18n.t("boards:drive.name.rename")}
          go={i18n.t("boards:drive.name.save")}
          initial={renaming.name}
          ext={renaming.ext}
          onClose={() => setRenaming(null)}
          onSubmit={async (name) => {
            await DriveAPI.UName(renaming.id, name);
            setNotice({ text: i18n.t("boards:drive.renamed") });
            onChanged();
          }}
        />
      )}
      {sharing && <ShareDialog kind="file" id={sharing.id} school={school} onClose={() => setSharing(null)} />}
      {publishing && <PublishDialog item={publishing} boards={writable} onClose={() => setPublishing(null)} />}
      {placing && (
        <MoveDialog
          placing={placing.how}
          items={placing.items}
          spaces={spaces}
          onClose={() => setPlacing(null)}
          onDone={(how, to) => {
            setPlacing(null);
            place(
              how,
              placing.items.map(({ id }) => id),
              to,
              homeOf(placing.items),
            );
          }}
        />
      )}
      <div className={style.noticeHost} role="status">
        {notice && (
          <div className={style.notice}>
            {notice.text}
            {notice.undo && (
              <button
                type="button"
                onClick={() => {
                  notice.undo?.();
                  setNotice(null);
                }}
              >
                {i18n.t("boards:drive.undo")}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );

  return { entriesOf, move, copy, trash, download, place, canCopy, layer };
};

export default useDriveActions;
