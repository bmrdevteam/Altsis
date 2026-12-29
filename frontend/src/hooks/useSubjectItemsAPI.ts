/**
 * @file 교과목 항목 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import type { TSubjectItems, TSubjectItemsPatch } from "types/subjectItems";

export default function useSubjectItemsAPI() {
  const database = useDatabase();

  async function RSubjectItems(school: string) {
    const { subjectItems } = await database.R({ location: `schools/${school}/subjectItems` });
    return subjectItems as TSubjectItems;
  }

  async function USubjectItems(school: string, data: TSubjectItemsPatch) {
    const { subjectItems } = await database.U({ location: `schools/${school}/subjectItems`, data });
    return subjectItems as TSubjectItems;
  }

  return { RSubjectItems, USubjectItems };
}
