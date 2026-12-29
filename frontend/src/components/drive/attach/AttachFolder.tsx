/** 첨부 창의 폴더 보기: 폴더로 들어가고, 그 자리에서 찾는다. */
import { ReactNode, useCallback, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TSchoolScope } from "hooks/useDriveAPI";
import { TDriveItem, TDriveSpace } from "types/drive";
import DriveIcon from "../DriveIcon";
import DriveSearch, { foundPlace } from "../DriveSearch";
import { BOARDS, spaceName } from "../driveView";
import useDriveFolder from "../useDriveFolder";
import style from "../drive.module.scss";
import AttachRow, { TPicking } from "./AttachRow";
import { pickOfItem } from "./attachFiles";

type Props = {
  /** 처음 자리. BOARDS면 보드를 먼저 고른다 */
  start: string;
  spaces: TDriveSpace[];
  scope: TSchoolScope;
  picking: TPicking;
};
type TStep = { id: string; name: string };

const NEWEST = { sort: "modified", order: "desc" } as const;

const Entry = ({ icon, name, onOpen }: { icon: ReactNode; name: string; onOpen: () => void }) => (
  <li className={style.item}>
    <button type="button" className={`${style.itemMain} ${style.attachEntry}`} onClick={onOpen}>
      {icon}
      <span className={style.itemText}>
        <span className={style.itemName}>
          <span>{name}</span>
        </span>
      </span>
      <Svg type="chevronRight" width="18px" height="18px" />
    </button>
  </li>
);

const Note = ({ text }: { text: string }) => <p className={style.attachNote}>{text}</p>;

const Inside = ({ space, folder, picking, onOpen }: { space: string; folder: string; picking: TPicking; onOpen: (item: TDriveItem) => void }) => {
  const { data, state, reload, more } = useDriveFolder(space, folder, NEWEST);
  if (state === "failed" || state === "gone") {
    return (
      <div className={style.attachNote} role="alert">
        {i18n.t(state === "gone" ? "boards:drive.noAccess" : "boards:drive.loadFailed")}
        <button type="button" className={style.linkButton} onClick={reload}>
          {i18n.t("boards:drive.retryLoad")}
        </button>
      </div>
    );
  }
  if (!data) return <Note text={i18n.t("boards:drive.loading")} />;
  if (!data.items.length) return <Note text={i18n.t(folder ? "boards:drive.emptyFolder" : "boards:drive.empty")} />;
  return (
    <>
      <ul className={style.list}>
        {data.items.map((item) =>
          item.kind === "folder" ? (
            <Entry key={item.id} icon={<DriveIcon item={item} size={30} />} name={item.name} onOpen={() => onOpen(item)} />
          ) : (
            <AttachRow key={item.id} pick={pickOfItem(item)} fileType={item.fileType} picking={picking} />
          ),
        )}
      </ul>
      {data.nextCursor && (
        <button type="button" className={style.more} onClick={more}>
          {i18n.t("boards:drive.more")}
        </button>
      )}
    </>
  );
};

const AttachFolder = ({ start, spaces, scope, picking }: Props) => {
  // 길: 첫 칸이 자리이고 그 뒤가 폴더다. 보드를 고르기 전에는 비어 있다.
  const [path, setPath] = useState<TStep[]>(() => {
    const space = spaces.find(({ id }) => id === start);
    return space ? [{ id: space.id, name: spaceName(space) }] : [];
  });
  const ignore = useCallback(() => {}, []);
  const boards = spaces.filter(({ type }) => type === "board");
  const { q } = picking;

  if (q) {
    return (
      <DriveSearch q={q} space={path[0]?.id} scope={scope} version={0} onFound={ignore}>
        {(items) => {
          const files = items.filter(({ kind }) => kind === "file");
          if (!files.length) return <Note text={i18n.t("boards:drive.noResults", { q })} />;
          return (
            <ul className={style.list}>
              {files.map((item) => (
                <AttachRow key={item.id} pick={pickOfItem(item)} fileType={item.fileType} sub={foundPlace(item)} picking={picking} />
              ))}
            </ul>
          );
        }}
      </DriveSearch>
    );
  }

  const root = start === BOARDS ? [{ id: "", name: i18n.t("boards:drive.boards") }] : [];
  const steps = [...root, ...path];
  return (
    <>
      {steps.length > 1 && (
        <nav className={style.attachPath} aria-label={i18n.t("boards:drive.attach.pathAria")}>
          {steps.slice(0, -1).map((step, i) => (
            <button key={step.id} type="button" className={style.linkButton} onClick={() => setPath(path.slice(0, i + 1 - root.length))}>
              {step.name} ›
            </button>
          ))}
          <strong>{steps[steps.length - 1].name}</strong>
        </nav>
      )}
      {path.length ? (
        <Inside
          space={path[0].id}
          folder={path.length > 1 ? path[path.length - 1].id : ""}
          picking={picking}
          onOpen={({ id, name }) => setPath([...path, { id, name }])}
        />
      ) : boards.length ? (
        <ul className={style.list}>
          {boards.map((board) => (
            <Entry
              key={board.id}
              icon={<Svg type="dashboard" width="20px" height="20px" />}
              name={board.name}
              onOpen={() => setPath([{ id: board.id, name: board.name }])}
            />
          ))}
        </ul>
      ) : (
        <Note text={i18n.t("boards:drive.noBoards")} />
      )}
    </>
  );
};

export default AttachFolder;
