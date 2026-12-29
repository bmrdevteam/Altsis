/**
 * 보드 ⋮ 메뉴의 「받은 파일」: 보드 메인의 드라이브 탭에서 이 보드에서 오간 파일만 연다(#2386).
 * 학원이 드라이브를 켜지 않았으면 드라이브 탭이 없으므로 메뉴도 없다.
 */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { boardMaterialsPath } from "components/material/materialView";
import { useAppNavigate } from "hooks/useAppNavigate";
import bStyle from "./boards.module.scss";

export const BoardMaterialsMenuItem = ({
  boardId,
  onPick,
}: {
  boardId: string;
  onPick: () => void;
}) => {
  const navigate = useAppNavigate();
  const driveEnabled = useDriveEnabled();
  if (!driveEnabled) return null;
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
      {i18n.t("boards:drive.received")}
    </button>
  );
};
