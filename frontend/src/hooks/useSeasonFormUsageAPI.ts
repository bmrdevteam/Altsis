/**
 * @file 학기 양식마다 쓴 자료가 있는지 묻는 API(admin|manager).
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import { TSeasonFormUsage, TSyllabusFormUpdates } from "types/seasons";

export default function useSeasonFormUsageAPI() {
  const database = useDatabase();

  async function RSeasonFormUsage(props: { params: { _id: string } }) {
    const { usage, syllabusUpdates, evaluationLabels } = await database.R({
      location: `seasons/${props.params._id}/form/usage`,
    });
    return {
      usage: usage as TSeasonFormUsage,
      // 옛 서버는 아래 두 값을 주지 않는다
      syllabusUpdates: (syllabusUpdates ?? { written: 0, forms: [] }) as TSyllabusFormUpdates,
      /** 값을 쓴 평가 항목의 이름. 없으면 usage.evaluation으로 통째로 잠근다 */
      evaluationLabels: evaluationLabels as string[] | undefined,
    };
  }

  return { RSeasonFormUsage };
}
