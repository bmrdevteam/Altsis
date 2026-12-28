/**
 * @file 수업 평가 파일 API(backend controllers/evaluationFiles.js).
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";

const pathOf = (enrollmentId: string, tail: string, query: Record<string, string>) =>
  `enrollments/${enrollmentId}/evaluation/files${tail}?${new URLSearchParams(query)}`;

export default function useEvaluationFileAPI() {
  const database = useDatabase();

  /** 파일 올리기. 평가에 넣는 것은 UEvaluation이 한다. */
  async function CEvaluationFile(props: { params: { _id: string }; query: { label: string }; data: FormData }) {
    const { originalName, key, mimeType, size } = await database.C({
      location: pathOf(props.params._id, "", props.query),
      data: props.data,
    });
    return {
      originalName: originalName as string,
      key: key as string,
      mimeType: mimeType as string,
      size: size as number,
    };
  }

  /** 짧게 쓰는 열람 주소. 그 평가를 볼 수 있는 사람만 받는다. */
  async function RSignedUrlEvaluationFile(props: {
    params: { _id: string };
    query: { label: string; key: string; fileName: string; view?: boolean };
  }) {
    const { view, ...query } = props.query;
    const { preSignedUrl } = await database.R({
      location: pathOf(props.params._id, "/signed", view ? { ...query, view: "true" } : query),
    });
    return { preSignedUrl: preSignedUrl as string };
  }

  return { CEvaluationFile, RSignedUrlEvaluationFile };
}
