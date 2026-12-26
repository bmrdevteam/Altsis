/**
 * 옮기거나 사본을 둘 폴더 고르기. 다른 자리의 보드에 둘 때는 몇 명이 보게 되는지 알리고 한 번 더 묻는다.
 */
import { useCallback, useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveSpace, TDriveTarget } from "types/drive";
import Choice from "./Choice";
import DriveDialog, { DialogButtons } from "./DriveDialog";
import NameDialog from "./NameDialog";
import { MY_SPACE, spaceName } from "./driveView";
import style from "./drive.module.scss";

export type TPlacing = "move" | "copy";
type Props = {
  placing: TPlacing;
  items: TDriveItem[];
  spaces: TDriveSpace[];
  onDone: (how: TPlacing, to: TDriveTarget) => void;
  onClose: () => void;
};
type TInside = { folders: TDriveItem[]; cursor: string | null };

const keyOf = ({ space, parent }: TDriveTarget) => `${space}/${parent ?? ""}`;

const MoveDialog = ({ placing, items, spaces, onDone, onClose }: Props) => {
  // 검색 결과에서는 있는 자리가 서로 다른 자료를 함께 고를 수 있다.
  const allIn = (to: TDriveTarget) => items.every((item) => keyOf(item) === keyOf(to));
  const [target, setTarget] = useState<TDriveTarget | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [inside, setInside] = useState<Record<string, TInside>>({});
  const [naming, setNaming] = useState(false);
  const [readers, setReaders] = useState<number | null>(null);
  const [how, setHow] = useState<TPlacing>("copy");
  const moving = new Set(items.map(({ id }) => id));

  const load = useCallback(async (to: TDriveTarget, cursor?: string) => {
    try {
      const page = await DriveAPI.RItems({ ...to, sort: "name", order: "asc", cursor });
      const folders = page.items.filter(({ kind }) => kind === "folder");
      // 폴더가 먼저 오므로, 파일이 섞이기 시작하면 폴더는 끝난 것이다.
      const next = folders.length === page.items.length ? page.nextCursor : null;
      setInside((current) => ({
        ...current,
        [keyOf(to)]: { folders: [...(cursor ? (current[keyOf(to)]?.folders ?? []) : []), ...folders], cursor: next },
      }));
    } catch (err) {
      ALERT_ERROR(err);
    }
  }, []);

  const open = (to: TDriveTarget) => {
    setOpened((current) => new Set(current).add(keyOf(to)));
    if (!inside[keyOf(to)]) load(to);
  };
  const toggle = (to: TDriveTarget) => {
    if (!opened.has(keyOf(to))) {
      open(to);
      return;
    }
    setOpened((current) => new Set(Array.from(current).filter((key) => key !== keyOf(to))));
  };

  // 지금 있는 자리는 처음부터 펼쳐 둔다.
  const startSpace = spaces.find(({ id }) => id === items[0].space)?.id ?? spaces[0]?.id;
  useEffect(() => {
    if (startSpace) open({ space: startSpace, parent: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때 한 번
  }, []);

  const go = async () => {
    if (!target) return;
    if (target.space === MY_SPACE || items.every(({ space }) => space === target.space)) {
      onDone(placing, target);
      return;
    }
    try {
      const space = await DriveAPI.RSpace(target.space);
      setReaders(space.readers ?? 0);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const node = (to: TDriveTarget, name: string, depth: number, options: { icon: string; disabled?: string }) => {
    const key = keyOf(to);
    const children = inside[key];
    const isOpen = opened.has(key);
    const on = target && keyOf(target) === key;
    return (
      <li key={key}>
        <div className={`${style.node} ${on ? style.nodeOn : ""}`} style={{ paddingLeft: depth * 20 }}>
          <button
            type="button"
            className={style.nodeToggle}
            aria-expanded={isOpen}
            aria-label={i18n.t(isOpen ? "boards:drive.move.close" : "boards:drive.move.open", { name })}
            disabled={Boolean(options.disabled)}
            onClick={() => toggle(to)}
          >
            <Svg type={isOpen ? "chevronDown" : "chevronRight"} width="18px" height="18px" />
          </button>
          <button
            type="button"
            className={style.nodeName}
            aria-pressed={Boolean(on)}
            disabled={Boolean(options.disabled)}
            onClick={() => {
              setTarget(to);
              open(to);
            }}
          >
            <Svg type={options.icon} width="20px" height="20px" />
            <span>{name}</span>
            {options.disabled && <small>{options.disabled}</small>}
          </button>
        </div>
        {isOpen && children && (
          <ul>
            {children.folders
              .filter(({ id }) => !(placing === "move" && moving.has(id)))
              .map((folder) => node({ space: to.space, parent: folder.id }, folder.name, depth + 1, { icon: "folder" }))}
            {children.cursor && (
              <li style={{ paddingLeft: (depth + 1) * 20 }}>
                <button type="button" className={style.linkButton} onClick={() => load(to, children.cursor ?? undefined)}>
                  {i18n.t("boards:drive.move.more")}
                </button>
              </li>
            )}
          </ul>
        )}
      </li>
    );
  };

  const titleKey = placing === "move" ? "drive.move.title" : "drive.move.copyTitle";
  const title =
    items.length === 1
      ? i18n.t(`boards:${titleKey}`, { name: items[0].name })
      : i18n.t(`boards:${countKey(`${titleKey}Many` as "drive.move.titleMany", items.length)}`, { n: items.length });

  if (readers !== null && target) {
    return (
      <DriveDialog
        key="confirm"
        title={i18n.t(`boards:${countKey("drive.toBoard.title", readers)}`, { n: readers })}
        onClose={onClose}
        footer={
          <DialogButtons
            go={i18n.t("boards:drive.toBoard.go")}
            onGo={() => onDone(placing === "copy" ? "copy" : how, target)}
            cancel={i18n.t("boards:drive.toBoard.back")}
            onCancel={() => setReaders(null)}
          />
        }
      >
        <p className={style.dialogSubject}>
          {items.length === 1 ? items[0].name : i18n.t(`boards:${countKey("drive.count", items.length)}`, { n: items.length })}
          {" → "}
          {spaces.find(({ id }) => id === target.space)?.name}
        </p>
        {placing === "move" && (
          <div className={style.choices} role="radiogroup" aria-label={title}>
            <Choice
              name="drive-board"
              label={i18n.t("boards:drive.toBoard.copy")}
              desc={i18n.t("boards:drive.toBoard.copyDesc")}
              checked={how === "copy"}
              onPick={() => setHow("copy")}
            />
            <Choice
              name="drive-board"
              label={i18n.t("boards:drive.toBoard.move")}
              desc={i18n.t("boards:drive.toBoard.moveDesc")}
              checked={how === "move"}
              onPick={() => setHow("move")}
            />
          </div>
        )}
      </DriveDialog>
    );
  }

  return (
    <>
      <DriveDialog
        title={title}
        onClose={onClose}
        footer={
          <>
            <button type="button" className={`${style.linkButton} ${style.footerStart}`} disabled={!target} onClick={() => setNaming(true)}>
              {i18n.t("boards:drive.newFolder")}
            </button>
            <DialogButtons
              go={i18n.t(placing === "move" ? "boards:drive.move.go" : "boards:drive.move.copyGo")}
              onGo={go}
              onCancel={onClose}
              disabled={!target || (placing === "move" && allIn(target))}
            />
          </>
        }
      >
        <ul className={style.tree} aria-label={i18n.t("boards:drive.move.treeAria")}>
          {spaces.map((space) =>
            node({ space: space.id, parent: null }, spaceName(space), 0, {
              icon: space.type === "user" ? "user" : "dashboard",
              disabled: space.canWrite ? undefined : i18n.t("boards:drive.move.noWrite"),
            }),
          )}
        </ul>
      </DriveDialog>
      {naming && target && (
        <NameDialog
          title={i18n.t("boards:drive.name.folder")}
          go={i18n.t("boards:drive.name.make")}
          initial={i18n.t("boards:drive.newFolder")}
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            const made = await DriveAPI.CFolder(target, name);
            await load(target);
            setTarget({ space: target.space, parent: made.id });
          }}
        />
      )}
    </>
  );
};

export default MoveDialog;
