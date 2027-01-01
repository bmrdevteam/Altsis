/** 자료의 자리 고르기. 넓은 화면은 왼쪽 칸, 휴대폰은 위쪽 단추 줄. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveSpace, TDriveSpaceDetail } from "types/drive";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import DriveMenu from "./DriveMenu";
import { BOARDS, MY_SPACE, readFolds, RECEIVED, sizeText, storeFolds, TNavFolds, TRASH } from "./driveView";
import { TDriveCreate } from "./useDriveCreate";
import style from "./drive.module.scss";

type Props = { spaces: TDriveSpace[]; drive: string; onGo: (drive: string) => void; create: TDriveCreate; version: number; narrow: boolean };

/** 막대는 이만큼 찼을 때부터 보인다. 거의 빈 막대는 스크롤 막대처럼 보인다. */
const BAR_FROM = 80;

/** 내 드라이브 사용량. 90%를 넘으면 붉게 보인다. */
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
      {percent >= BAR_FROM && (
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
  // 내 드라이브가 없는 계정(학부모)은 보드의 파일을 보기만 해, 버린 것도 없다
  const hasMine = spaces.some(({ id }) => id === MY_SPACE);
  const boards = spaces.filter(({ type }) => type === "board");
  const isBoard = boards.some(({ id }) => id === drive);
  const [folds, setFolds] = useState(readFolds);
  const fold = (next: Partial<TNavFolds>) => {
    const merged = { ...folds, ...next };
    setFolds(merged);
    storeFolds(merged);
  };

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
        {hasMine && (
          <button
            type="button"
            className={`${style.iconButton} ${style.chipEnd}`}
            aria-current={drive === TRASH ? "page" : undefined}
            aria-label={i18n.t("boards:drive.trash")}
            onClick={() => onGo(TRASH)}
          >
            <Svg type="trash" width="22px" height="22px" />
          </button>
        )}
      </nav>
    );
  }

  const link = (key: string, icon: string, label: string, on = drive === key) => (
    <button
      type="button"
      className={style.navItem}
      aria-current={on ? "page" : undefined}
      aria-label={folds.nav ? label : undefined}
      title={folds.nav ? label : undefined}
      onClick={() => onGo(key)}
    >
      <Svg type={icon} width="20px" height="20px" />
      {!folds.nav && <span>{label}</span>}
    </button>
  );
  const foldLabel = i18n.t(folds.nav ? "boards:drive.navOpen" : "boards:drive.navClose");
  const boardsLabel = i18n.t(folds.boards ? "boards:drive.boardsOpen" : "boards:drive.boardsClose");
  const showBoards = !folds.nav && !folds.boards;
  return (
    <div className={`${style.nav} ${folds.nav ? style.navFolded : ""}`}>
      <div className={style.navTop}>
        {create.entries.length > 0 && (
          <DriveMenu entries={create.entries} className={`${style.buttonMain} ${style.navCreate}`} label={folds.nav ? i18n.t("boards:drive.create") : undefined}>
            <Svg type="plus" width="18px" height="18px" />
            {!folds.nav && i18n.t("boards:drive.create")}
          </DriveMenu>
        )}
        <button type="button" className={style.iconButton} aria-expanded={!folds.nav} aria-label={foldLabel} title={foldLabel} onClick={() => fold({ nav: !folds.nav })}>
          <Svg type={folds.nav ? "chevronRight" : "chevronLeft"} width="20px" height="20px" />
        </button>
      </div>
      <nav aria-label={i18n.t("boards:drive.navAria")} className={style.navScroll}>
        <ul>
          {hasMine && <li>{link(MY_SPACE, "user", i18n.t("boards:drive.mine"))}</li>}
          <li className={style.navGroup}>
            {link(BOARDS, "dashboard", i18n.t("boards:drive.boards"), drive === BOARDS || (isBoard && !showBoards))}
            {!folds.nav && boards.length > 0 && (
              <button
                type="button"
                className={style.iconButton}
                aria-expanded={!folds.boards}
                aria-label={boardsLabel}
                title={boardsLabel}
                onClick={() => fold({ boards: !folds.boards })}
              >
                <Svg type={folds.boards ? "chevronRight" : "chevronDown"} width="20px" height="20px" />
              </button>
            )}
          </li>
          {showBoards &&
            boards.map((board) => (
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
          <li>{link(RECEIVED, "inbox", i18n.t("boards:drive.received"))}</li>
          {hasMine && <li>{link(TRASH, "trash", i18n.t("boards:drive.trash"))}</li>}
        </ul>
      </nav>
      {hasMine && !folds.nav && <Usage version={version} />}
    </div>
  );
};

export default DriveNav;
