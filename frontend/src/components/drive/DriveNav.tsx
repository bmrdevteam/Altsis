/** 자료의 자리 고르기. 넓은 화면은 왼쪽 칸, 휴대폰은 위쪽 단추 줄. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveSpace, TDriveSpaceDetail } from "types/drive";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import DriveMenu from "./DriveMenu";
import { BOARDS, MY_SPACE, RECEIVED, sizeText, TRASH } from "./driveView";
import { TDriveCreate } from "./useDriveCreate";
import style from "./drive.module.scss";

type Props = { spaces: TDriveSpace[]; drive: string; onGo: (drive: string) => void; create: TDriveCreate; version: number; narrow: boolean };

/** 내 자료 사용량. 90%를 넘으면 붉게 보인다. */
const Usage = ({ version }: { version: number }) => {
  const [mine, setMine] = useState<TDriveSpaceDetail | null>(null);
  useEffect(() => {
    let live = true;
    DriveAPI.RSpace(MY_SPACE)
      .then((next) => live && setMine(next))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [version]);
  if (!mine) return null;
  const percent = mine.limit ? Math.min(100, Math.round((mine.used / mine.limit) * 100)) : 0;
  return (
    <div className={style.usage}>
      {mine.limit != null && (
        <span
          className={`${style.bar} ${percent >= 90 ? style.barFull : ""}`}
          role="progressbar"
          aria-label={i18n.t("boards:drive.usedAria")}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${percent}%` }} />
        </span>
      )}
      <small>
        {mine.limit == null
          ? i18n.t("boards:drive.usedOnly", { used: sizeText(mine.used) })
          : i18n.t("boards:drive.used", { used: sizeText(mine.used), limit: sizeText(mine.limit) })}
      </small>
      {percent >= 100 && <small className={style.error}>{i18n.t("boards:drive.full")}</small>}
    </div>
  );
};

const DriveNav = ({ spaces, drive, onGo, create, version, narrow }: Props) => {
  const hasMine = spaces.some(({ id }) => id === MY_SPACE);
  const boards = spaces.filter(({ type }) => type === "board");
  const isBoard = boards.some(({ id }) => id === drive);

  if (narrow) {
    const chip = (key: string, label: string, on: boolean) => (
      <button key={key} type="button" className={style.chip} aria-current={on ? "page" : undefined} onClick={() => onGo(key)}>
        {label}
      </button>
    );
    return (
      <nav className={style.chips} aria-label={i18n.t("boards:drive.navAria")}>
        {hasMine && chip(MY_SPACE, i18n.t("boards:drive.mine"), drive === MY_SPACE)}
        {chip(BOARDS, i18n.t("boards:drive.boards"), drive === BOARDS || isBoard)}
        {chip(RECEIVED, i18n.t("boards:drive.received"), drive === RECEIVED)}
        <button
          type="button"
          className={`${style.iconButton} ${style.chipEnd}`}
          aria-current={drive === TRASH ? "page" : undefined}
          aria-label={i18n.t("boards:drive.trash")}
          onClick={() => onGo(TRASH)}
        >
          <Svg type="trash" width="22px" height="22px" />
        </button>
      </nav>
    );
  }

  const link = (key: string, icon: string, label: string) => (
    <li key={key}>
      <button type="button" className={style.navItem} aria-current={drive === key ? "page" : undefined} onClick={() => onGo(key)}>
        <Svg type={icon} width="20px" height="20px" />
        <span>{label}</span>
      </button>
    </li>
  );
  return (
    <div className={style.nav}>
      {create.entries.length > 0 && (
        <DriveMenu entries={create.entries} className={`${style.buttonMain} ${style.navCreate}`}>
          <Svg type="plus" width="18px" height="18px" />
          {i18n.t("boards:drive.create")}
        </DriveMenu>
      )}
      <nav aria-label={i18n.t("boards:drive.navAria")} className={style.navScroll}>
        <ul>
          {hasMine && link(MY_SPACE, "user", i18n.t("boards:drive.mine"))}
          {link(BOARDS, "dashboard", i18n.t("boards:drive.boards"))}
          {boards.map((board) => (
            <li key={board.id}>
              <button
                type="button"
                className={`${style.navItem} ${style.navBoard}`}
                aria-current={drive === board.id ? "page" : undefined}
                title={board.name}
                onClick={() => onGo(board.id)}
              >
                <i aria-hidden style={{ background: resolveBoardCoverColor(board.color, board.id) }} />
                <span>{board.name}</span>
              </button>
            </li>
          ))}
          {link(RECEIVED, "inbox", i18n.t("boards:drive.received"))}
          {link(TRASH, "trash", i18n.t("boards:drive.trash"))}
        </ul>
      </nav>
      {hasMine && <Usage version={version} />}
    </div>
  );
};

export default DriveNav;
