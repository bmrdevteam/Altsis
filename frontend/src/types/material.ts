/** 자료 모아보기(#2386): 보드와 채팅에서 나에게 온 파일. */
export type TMaterialKind = "file";
/** 파일 유형. 서버가 파일 이름으로 정한다(backend services/materialFileTypes.js). */
export type TMaterialFileType =
  "image" | "pdf" | "doc" | "sheet" | "slide" | "other";

export type TMaterialSource = {
  type: "chat" | "post";
  /** 출처 종류 이름: 채팅·문서 */
  place: string;
  /** 채팅방·글 이름(없으면 빈 문자열) */
  title: string;
  boardId?: string;
  boardName?: string;
  roomId?: string;
  postId?: string;
};

export type TMaterial = {
  /** 내려받기·숨기기에 쓰는 id (`chat:<파일>`, `post:<글>:<순번>`) */
  id: string;
  kind: TMaterialKind;
  fileType?: TMaterialFileType;
  /** 이미지일 때만: 목록에 바로 보일 그림 주소(잠깐만 살아 있다) */
  thumbnailUrl?: string;
  name: string;
  date: string;
  size?: number;
  mimeType?: string;
  person: string;
  /** 내가 올린 채팅 파일(자료함에서 숨길 수 있음) */
  mine: boolean;
  source: TMaterialSource;
};

export type TMaterialQuery = {
  scope: "board" | "room" | "all";
  board?: string;
  room?: string;
  school?: string;
  season?: string;
  kind?: "all" | TMaterialKind | TMaterialFileType;
  q?: string;
  before?: string;
  limit?: number;
};

/** 「불러오기」가 고를 내 활동 응답 하나(backend services/myResponses.js). */
export type TMyResponse = {
  /** 응답(AltSheetRow) id */
  id: string;
  formId: string;
  formTitle: string;
  /** 응답의 제목(「제목」 칸 등). 없으면 빈 문자열 */
  title: string;
  date: string;
  boardId: string;
  boardName: string;
};

export type TMyResponseQuery = {
  scope: "board" | "all";
  board?: string;
  school?: string;
  season?: string;
  q?: string;
  before?: string;
  limit?: number;
};
