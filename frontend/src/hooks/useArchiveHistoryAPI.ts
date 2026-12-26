/**
 * @file 학생 기록의 변경 이력 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";

/** 저장 하나에서 바뀐 것. 단일 기록이면 rowId가 없다 */
export type TArchiveHistoryEntry =
  | { kind: "edit"; rowId?: string; field: string; before: any; after: any }
  | { kind: "add" | "remove"; rowId: string; values: Record<string, any> };

export type TArchiveHistory = {
  _id: string;
  archive: string;
  by: string;
  byName: string;
  /** 화면에서 바로 고친 것이면 비어 있다 */
  via: "" | "excel" | "undo" | "alter";
  createdAt: string;
  entries: TArchiveHistoryEntry[];
};

export default function useArchiveHistoryAPI() {
  const database = useDatabase();

  /** 새것부터 한 쪽. 내가 고칠 수 있는 학생의 것만 온다. before를 주면 그 시각보다 앞선 것 */
  async function RArchiveHistory(data: { registrations: string[]; label: string; rowId?: string; before?: string }) {
    const { history, more } = await database.C({ location: "archives/history/search", data });
    return { history: history as TArchiveHistory[], more: more as boolean };
  }

  return { RArchiveHistory };
}
