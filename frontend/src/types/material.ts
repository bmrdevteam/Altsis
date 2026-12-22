/** 자료 모아보기(#2386): 내가 낸 응답, 나에게 온 파일, 내 Alter 결과물. */
export type TMaterialKind = "response" | "file" | "alter";

export type TMaterialSource = {
  type: "chat" | "post" | "form" | "alter";
  /** 출처 종류 이름: 채팅·문서·활동·Alter */
  place: string;
  /** 채팅방·글·대화 이름(없으면 빈 문자열) */
  title: string;
  boardId?: string;
  boardName?: string;
  roomId?: string;
  postId?: string;
  formId?: string;
  rowId?: string;
  conversationId?: string;
};

export type TMaterial = {
  /** 내려받기·숨기기에 쓰는 id (`chat:<파일>`, `post:<글>:<순번>`, `row:<응답>` 등) */
  id: string;
  kind: TMaterialKind;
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
  kind?: "all" | TMaterialKind;
  q?: string;
  before?: string;
  limit?: number;
};
