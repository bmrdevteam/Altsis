export type TAiModelInfo = { model: string; name: string; rate: number };

/** 고급 모델 설정. selected는 모델 이름이거나 "none"(쓰지 않음). */
export type TUpperModelSetting = {
  base: TAiModelInfo;
  choices: TAiModelInfo[];
  selected: string;
};

export type TAiModelUsageRow = TAiModelInfo & {
  provider: string;
  upper: boolean;
  /** 배수를 두기 전에 1배로 센 기록 */
  beforeRate: boolean;
  calls: number;
  tokens: number;
  alts: number;
};

export type TAiModelUsage = {
  month: string;
  models: TAiModelUsageRow[];
  /** 이 달에 자체 키로 쓴 기록이 있는가 */
  ownKey: boolean;
};
