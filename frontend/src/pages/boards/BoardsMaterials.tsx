/**
 * 보드 메인의 「자료」 탭(#2386): 지금 학교·학기의 내 보드와 내 채팅에서 오간 파일.
 * 보드로 좁힐 때 고를 보드는 이 화면의 보드 목록과 같다.
 */
import { useMemo } from "react";
import MaterialList from "components/material/MaterialList";
import { TMaterialHome } from "components/material/materialView";
import { TBoard } from "types/board";

const HOME: TMaterialHome = { scope: "all" };

const BoardsMaterials = ({ boards }: { boards: TBoard[] }) => {
  const options = useMemo(
    () => boards.map((board) => ({ id: board._id, name: board.name })),
    [boards],
  );
  return <MaterialList home={HOME} boards={options} remember />;
};

export default BoardsMaterials;
