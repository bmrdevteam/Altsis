/** 그림을 만드는 AI 설정. selected가 "none"이면 그림을 만들지 않는다. */
export type TImageAiSetting = {
  selected: "gemini" | "openai" | "none";
  /** 쓸 키가 있는가 */
  ready: boolean;
  /** 그림용으로 따로 넣은 키의 가린 값 */
  apiKeyHint: string | null;
  /** 글 AI와 같은 회사라 키를 따로 넣지 않아도 되는 제공자 */
  sharedProvider: "gemini" | "openai" | null;
  /** 글을 쓰는 모델의 이름 */
  textName: string;
};

export type TAiModelUsageRow = {
  /** 토큰으로 세는 모델, 횟수로 세는 그림·웹 검색 */
  kind: "model" | "image" | "search";
  provider: string;
  model: string;
  name: string;
  /** 배수를 두기 전에 1배로 센 기록 */
  beforeRate: boolean;
  calls: number;
  tokens: number;
  /** model일 때의 Alt 배수 */
  rate?: number;
  /** image·search일 때 한 번의 Alt */
  each?: number;
  alts: number;
};

export type TAiModelUsage = {
  month: string;
  models: TAiModelUsageRow[];
  /** 이 달에 자체 키로 쓴 기록이 있는가 */
  ownKey: boolean;
};
