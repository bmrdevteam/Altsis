/** 같은 보드의 다른 활동을 여는 법: 어느 응답을 열지(row), 어느 응답에서 이어 쓸지(from) */
export type TOpenActivity = { mode: "respond" | "drafts" | "responses"; row?: string; from?: string };
