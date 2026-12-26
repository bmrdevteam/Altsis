/**
 * 보드 메인의 「자료」 탭(#2386): 지금 학교·학기의 내 보드와 내 채팅에서 오간 파일.
 * 보드로 좁힐 때 고를 보드는 이 화면의 보드 목록과 같다.
 * 학원이 자료 드라이브를 켰으면 폴더가 있는 화면이 되고, 이 목록은 그 안의 「받은 파일」이 된다.
 */
import { useMemo } from "react";
import DriveScreen from "components/drive/DriveScreen";
import useDriveEnabled from "components/drive/useDriveEnabled";
import MaterialList from "components/material/MaterialList";
import { TMaterialHome } from "components/material/materialView";
import { TBoard } from "types/board";

const HOME: TMaterialHome = { scope: "all" };

const BoardsMaterials = ({ boards }: { boards: TBoard[] }) => {
  const driveEnabled = useDriveEnabled();
  const options = useMemo(
    () => boards.map((board) => ({ id: board._id, name: board.name })),
    [boards],
  );
  const received = (canSave: boolean) => (
    <MaterialList home={HOME} boards={options} remember canSave={canSave} />
  );
  return driveEnabled ? <DriveScreen received={received} /> : received(false);
};

export default BoardsMaterials;
