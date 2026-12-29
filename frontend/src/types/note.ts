import { TDriveItem } from "types/drive";

/** 메모지의 종류. 알림이 있으면 reminder(리마인더), 없으면 memo */
export type TNoteKind = "memo" | "reminder";

/** 메모지 하나(backend services/personalNotes.js). 알림을 켜고 끄면 kind와 id가 함께 바뀐다. */
export type TNote = {
  id: string;
  kind: TNoteKind;
  text: string;
  /** 알림 시각. 알림이 없으면 null */
  at: string | null;
  completed: boolean;
  /** 내 드라이브에 있는 파일. 드라이브에서 버린 것은 오지 않는다 */
  files: TDriveItem[];
};

/** 저장할 값. files를 보내지 않으면 붙인 파일은 그대로다 */
export type TNoteInput = { text: string; at: string | null; files?: string[] };
