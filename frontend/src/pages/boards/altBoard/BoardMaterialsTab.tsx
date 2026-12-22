import MaterialList from "components/material/MaterialList";

/** 보드 「자료」 탭(#2386): 이 보드에서 내가 낸 응답과 오간 파일. 문서 탭과 같은 위 여백. */
const BoardMaterialsTab = ({ boardId }: { boardId: string }) => (
  <div style={{ paddingTop: 20 }}>
    <MaterialList home={{ scope: "board", boardId }} remember />
  </div>
);

export default BoardMaterialsTab;
