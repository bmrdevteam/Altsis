/** @file 활동을 쓸 때 돕는 자료: 학생 찾기, 앞 활동의 답 이어 쓰기(backend controllers/activityLinks.js). */
import useDatabase from "hooks/useDatabase";
import type { TCarryItem, TNextOfRow, TPickedStudent } from "types/activityLink";
import { queryString as QUERY_BUILDER } from "utils/queryString";

export default function useActivityLinkAPI() {
  const database = useDatabase();

  async function RActivityStudents(props: { query: { form: string; q?: string } }) {
    return (await database.R({ location: "alt-sheet-rows/students" + QUERY_BUILDER(props.query) })) as { students: TPickedStudent[]; mine: TPickedStudent[] };
  }

  async function RActivityCarry(props: { query: { form: string } }) {
    return (await database.R({ location: "alt-sheet-rows/carry" + QUERY_BUILDER(props.query) })) as { sources: string[]; items: TCarryItem[] };
  }

  async function RActivityNext(props: { query: { row: string } }) {
    return (await database.R({ location: "alt-sheet-rows/next" + QUERY_BUILDER(props.query) })) as { next: TNextOfRow | null };
  }

  return { RActivityStudents, RActivityCarry, RActivityNext };
}
