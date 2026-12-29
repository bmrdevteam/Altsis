/** @file 메모지 API. useAPIv2가 너무 커서(큰 파일 래칫) 드라이브 API처럼 따로 둔다. */
import axios from "axios";
import { TNote, TNoteInput } from "types/note";

type TNoteRef = Pick<TNote, "kind" | "id">;

const call = async <T,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, data?: unknown): Promise<T> => {
  const { data: body } = await axios.request<T>({
    method,
    url: `${process.env.REACT_APP_SERVER_URL}/api/notes${path}`,
    data,
    withCredentials: true,
  });
  return body;
};

const pathOf = ({ kind, id }: TNoteRef) => `/${kind}/${id}`;

export const NoteAPI = {
  /** done이면 끝낸 것 */
  RNotes: (done = false) => call<{ notes: TNote[] }>("GET", done ? "?range=done" : "").then(({ notes }) => notes),
  CNote: (input: TNoteInput) => call<{ note: TNote }>("POST", "", input).then(({ note }) => note),
  UNote: (note: TNoteRef, input: TNoteInput) => call<{ note: TNote }>("PUT", pathOf(note), input).then(({ note: saved }) => saved),
  UCompleteNote: (note: TNoteRef) => call<object>("PUT", `${pathOf(note)}/complete`),
  UReopenNote: (note: TNoteRef) => call<object>("PUT", `${pathOf(note)}/reopen`),
  DNote: (note: TNoteRef) => call<object>("DELETE", pathOf(note)),
};
