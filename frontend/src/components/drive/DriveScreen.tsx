/**
 * 보드 메인의 「자료」 탭(학원이 자료 드라이브를 켰을 때): 내 자료·보드 자료·받은 파일·휴지통.
 * 받은 파일은 지금까지의 자료 목록(BoardsMaterials)이고, 여는 쪽에서 넣어 준다.
 */
import { ReactNode, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveSpace } from "types/drive";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import DriveEmpty from "./DriveEmpty";
import DriveFolder from "./DriveFolder";
import DriveNav from "./DriveNav";
import DriveTrash from "./DriveTrash";
import UploadTray from "./UploadTray";
import { BOARDS, MY_SPACE, RECEIVED, TRASH } from "./driveView";
import OpenFile from "./file/OpenFile";
import useDriveChanges from "./useDriveChanges";
import useDriveCreate from "./useDriveCreate";
import useDrivePlace from "./useDrivePlace";
import useDriveSpaces from "./useDriveSpaces";
import useNarrow from "hooks/useNarrow";
import style from "./drive.module.scss";

/** 받은 파일의 조건이 담긴 옛 주소(`/boards?mBoard=…#materials`)는 받은 파일로 연다. */
const RECEIVED_PARAMS = ["mBoard", "mKind", "mQ"];

const BoardPicker = ({ boards, onGo }: { boards: TDriveSpace[]; onGo: (id: string) => void }) => (
  <div className={style.folder}>
    <header className={style.head}>
      <h3 className={style.title}>{i18n.t("boards:drive.boards")}</h3>
    </header>
    {boards.length ? (
      <ul className={`${style.grid} ${style.boardGrid}`}>
        {boards.map((board) => (
          <li key={board.id} className={style.item}>
            <button type="button" className={style.itemMain} onClick={() => onGo(board.id)}>
              <span className={`${style.icon} ${style.boardIcon}`} style={{ background: resolveBoardCoverColor(board.color, board.id) }}>
                <Svg type="dashboard" width="20px" height="20px" />
              </span>
              <span className={style.itemText}>
                <span className={style.itemName}>{board.name}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <DriveEmpty icon="dashboard" title={i18n.t("boards:drive.noBoards")} />
    )}
  </div>
);

const DriveScreen = ({ received }: { received: (canSave: boolean) => ReactNode }) => {
  const { search } = useLocation();
  const { place, go } = useDrivePlace();
  const { spaces, failed, reload, scope } = useDriveSpaces([BOARDS, RECEIVED, TRASH].includes(place.drive) ? "" : place.drive);
  const { version, changed } = useDriveChanges();
  const narrow = useNarrow();
  const [lost, setLost] = useState("");

  const hasMine = Boolean(spaces?.some(({ id }) => id === MY_SPACE));
  const params = new URLSearchParams(search);
  const home = hasMine ? MY_SPACE : BOARDS;
  const drive = place.drive || (RECEIVED_PARAMS.some((key) => params.has(key)) ? RECEIVED : home);
  const isFolder = ![BOARDS, RECEIVED, TRASH].includes(drive);
  const here = spaces?.find(({ id }) => id === drive);

  // 자료 하나를 가리키는 링크는 그 자료가 있는 폴더를 열고 정보를 보인다.
  const linked = !place.drive && place.item;
  useEffect(() => {
    if (!linked) return undefined;
    let live = true;
    DriveAPI.RItem(linked)
      .then(({ item }) => {
        if (!live) return;
        go(
          item.kind === "folder"
            ? { drive: item.space, folder: item.id }
            : { drive: item.space, folder: item.parent ?? "", item: item.id },
          { replace: true },
        );
      })
      .catch(() => live && setLost(linked));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go는 주소가 바뀔 때마다 새로 생긴다
  }, [linked]);

  // 폴더를 보고 있지 않을 때(보드 고르기·받은 파일·휴지통) 만든 것은 내 자료에 둔다.
  const target = isFolder ? { space: drive, parent: place.folder || null } : { space: MY_SPACE, parent: null };
  const canCreate = isFolder ? Boolean(here?.canWrite) : hasMine;
  const { create, layer } = useDriveCreate(target, canCreate, (to, file) => {
    changed();
    if (file) go({ drive: to.space, folder: to.parent ?? "", open: file.id, as: "edit" });
    else if (!isFolder) go({ drive: to.space });
  });

  if (!spaces || (linked && lost !== linked)) {
    return (
      <p className={style.note} role="status">
        {i18n.t("boards:drive.loading")}
      </p>
    );
  }

  // 읽지 못한 것을 「볼 수 있는 보드가 없습니다」로 알리지 않는다.
  if (failed) {
    return (
      <DriveEmpty icon="file" title={i18n.t("boards:drive.loadFailed")}>
        <button type="button" className={style.button} onClick={reload}>
          {i18n.t("boards:drive.retryLoad")}
        </button>
      </DriveEmpty>
    );
  }

  const content = () => {
    if (linked) {
      return (
        <DriveEmpty icon="file" title={i18n.t("boards:drive.noAccess")} desc={i18n.t("boards:drive.noAccessDesc")}>
          <button type="button" className={style.button} onClick={() => go({}, { replace: true })}>
            {i18n.t("boards:drive.goMine")}
          </button>
        </DriveEmpty>
      );
    }
    if (drive === RECEIVED) {
      return (
        <>
          <h3 className={style.title}>{i18n.t("boards:drive.received")}</h3>
          {received(hasMine)}
        </>
      );
    }
    if (drive === TRASH) return <DriveTrash scope={scope} version={version} changed={changed} />;
    if (drive === BOARDS) {
      return <BoardPicker boards={spaces.filter(({ type }) => type === "board")} onGo={(id) => go({ drive: id })} />;
    }
    return (
      <DriveFolder
        space={drive}
        folder={place.folder}
        info={place.item}
        go={go}
        spaces={spaces}
        scope={scope}
        create={create}
        version={version}
        changed={changed}
      />
    );
  };

  return (
    <div className={style.screen}>
      <DriveNav spaces={spaces} drive={linked ? "" : drive} onGo={(next) => go({ drive: next })} create={create} version={version} narrow={narrow} />
      <div className={style.content}>{content()}</div>
      <UploadTray hidden={Boolean(place.open)} />
      <OpenFile place={place} go={go} onChanged={changed} hasMine={hasMine} />
      {layer}
    </div>
  );
};

export default DriveScreen;
