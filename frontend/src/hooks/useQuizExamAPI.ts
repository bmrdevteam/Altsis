/**
 * @file 퀴즈의 시험 응시와 직접 채점 API(backend routes/quizExams.js).
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import { afterRowWrite } from "pages/boards/schoolTodosCache";
import { TAltSheetRow } from "types/altSheet";
import { TExamAttempt, TMyExamAnswer } from "types/quizExam";

export default function useQuizExamAPI() {
  const database = useDatabase();

  async function RQuizExam(props: { params: { form: string } }) {
    return (await database.R({ location: `quiz-exams/${props.params.form}` })) as TMyExamAnswer;
  }

  async function CQuizExamStart(props: { params: { form: string } }) {
    return (await database.C({ location: `quiz-exams/${props.params.form}/start`, data: {} })) as TMyExamAnswer;
  }

  async function UQuizExamAnswers(props: { params: { form: string }; data: { data: Record<string, any> } }) {
    return (await database.U({ location: `quiz-exams/${props.params.form}/answers`, data: props.data })) as { savedAt: string };
  }

  async function CQuizExamLeave(props: { params: { form: string }; data: { away: boolean } }) {
    await database.C({ location: `quiz-exams/${props.params.form}/leave`, data: props.data });
  }

  async function CQuizExamFinish(props: { params: { form: string }; data: { data: Record<string, any>; timeUp: boolean } }) {
    return (await database.C({ location: `quiz-exams/${props.params.form}/finish`, data: props.data })) as TMyExamAnswer;
  }

  async function RQuizExamAttempts(props: { params: { form: string } }) {
    return (await database.R({ location: `quiz-exams/${props.params.form}/attempts` })) as { now: string; attempts: TExamAttempt[] };
  }

  async function UQuizExamExtraTime(props: { params: { form: string }; data: { userId: string; minutes: number } }) {
    return (await database.U({ location: `quiz-exams/${props.params.form}/extra-time`, data: props.data })) as { extraMinutes: number };
  }

  async function UQuizRowScores(props: { params: { form: string; row: string }; data: { scores: Record<string, number | null> } }) {
    const { row } = await database.U({ location: `quiz-exams/${props.params.form}/rows/${props.params.row}/scores`, data: props.data });
    return { row: row as TAltSheetRow };
  }

  return {
    RQuizExam,
    CQuizExamStart,
    UQuizExamAnswers,
    CQuizExamLeave,
    CQuizExamFinish: afterRowWrite(CQuizExamFinish),
    RQuizExamAttempts,
    UQuizExamExtraTime,
    UQuizRowScores: afterRowWrite(UQuizRowScores),
  };
}
