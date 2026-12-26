/**
 * 보드 화면에서 그 보드의 자료로 가는 길(#2386). 자료는 보드 메인의 탭으로 옮겼으므로,
 * 보드 화면은 ⋮ 메뉴의 「자료」와, 이미 나간 보드 자료 탭 주소(`#materials`, `#자료`)를 넘겨 주는 일만 한다.
 * 학원이 자료 드라이브를 켰으면 보드에 자료 탭이 있으므로 넘기지 않고, 메뉴는 「받은 파일」이 된다.
 */
import i18n from "i18n";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Svg from "assets/svg/Svg";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { boardMaterialsPath } from "components/material/materialView";
import { useAppNavigate } from "hooks/useAppNavigate";
import { BOARD_TAB, boardTabOfHash } from "utils/boardTabs";
import bStyle from "./boards.module.scss";

/**
 * 주소가 옛 보드 자료 탭이면 보드 메인의 자료 탭(그 보드로 좁힘)으로 보낸다.
 * 돌려주는 값이 true인 동안 보드 화면은 그리지 않는다(수업 화면으로 넘기는 일도 하지 않는다).
 */
export const useBoardMaterialsRedirect = (
  boardId: string | undefined,
): boolean => {
  const location = useLocation();
  const navigate = useAppNavigate();
  const driveEnabled = useDriveEnabled();
  const wanted =
    !driveEnabled && boardTabOfHash(location.hash) === BOARD_TAB.materials;
  useEffect(() => {
    if (wanted && boardId)
      navigate(boardMaterialsPath(boardId), { replace: true });
  }, [wanted, boardId, navigate]);
  return wanted;
};

/** 보드 ⋮ 메뉴의 「자료」: 보드 메인의 자료 탭을 이 보드로 좁혀 연다. */
export const BoardMaterialsMenuItem = ({
  boardId,
  onPick,
}: {
  boardId: string;
  onPick: () => void;
}) => {
  const navigate = useAppNavigate();
  const driveEnabled = useDriveEnabled();
  return (
    <button
      type="button"
      className={bStyle.headerActionItem}
      role="menuitem"
      onClick={() => {
        onPick();
        navigate(boardMaterialsPath(boardId));
      }}
    >
      <Svg type="file" width="16px" height="16px" />
      {i18n.t(driveEnabled ? "boards:drive.received" : "boards:detail.materials")}
    </button>
  );
};
