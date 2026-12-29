/**
 * 보드 커버 저장 한 곳(#2587). 만들기·관리 두 창이 같이 쓴다.
 * 예전에는 관리 창이 「URL 입력」 주소를 보내지 않았고, 만들기 창은 주소를 색 칸(coverColor)에 넣어 커버가 하얗게 비었다.
 */
export type TBoardCoverChange = { file?: File | null; url?: string; removed?: boolean };

export const saveBoardCover = async (BoardAPI: any, boardId: string, change: TBoardCoverChange) => {
  if (change.file) {
    const formData = new FormData();
    formData.append("img", change.file);
    return BoardAPI.UBoardCoverImage({ params: { _id: boardId }, data: formData });
  }
  if (change.url?.trim()) return BoardAPI.UBoard({ params: { _id: boardId }, data: { coverImage: change.url.trim() } });
  if (change.removed) return BoardAPI.DBoardCoverImage({ params: { _id: boardId } });
};
