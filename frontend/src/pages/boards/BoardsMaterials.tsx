/**
 * 보드 메인의 「드라이브」 탭. 학원이 드라이브를 켰을 때만 탭이 있다(pages/boards/Index.tsx).
 * 「받은 파일」은 지금 학교·학기의 내 보드와 내 채팅에서 오간 파일(#2386)이고, 고를 보드는 이 화면의 보드 목록과 같다.
 */
import { useMemo } from "react";
import DriveScreen from "components/drive/DriveScreen";
import MaterialList from "components/material/MaterialList";
import { TMaterialHome } from "components/material/materialView";
import { TBoard } from "types/board";

const HOME: TMaterialHome = { scope: "all" };

const BoardsMaterials = ({ boards }: { boards: TBoard[] }) => {
  const options = useMemo(
    () => boards.map((board) => ({ id: board._id, name: board.name })),
    [boards],
  );
  const received = (canSave: boolean) => (
    <MaterialList home={HOME} boards={options} remember canSave={canSave} />
  );
  return <DriveScreen received={received} />;
};

export default BoardsMaterials;
