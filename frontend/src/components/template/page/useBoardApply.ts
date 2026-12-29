/**
 * 템플릿 하나를 고른 보드들에 차례로 넣는다. 보드마다 결과가 따로 남아, 일부만 실패해도 어디에 들어갔는지 보인다.
 * 실패한 보드는 고른 채로 두므로 다시 누르면 그 보드만 다시 넣는다. 들어간 보드에는 두 번 넣지 않는다.
 */
import { useEffect, useRef, useState } from "react";
import { alertErrorText } from "hooks/_message";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import useDocApply from "./useDocApply";

export type TBoardResult =
  | { state: "busy" }
  /** made: 생긴 활동이나 문서의 _id, missing: 다시 지정할 결재자·회람 대상 수 */
  | { state: "done"; made: string; missing: number }
  | { state: "failed"; reason: string };

type TOptions = {
  season?: string;
  /** 고른 스타일을 입힌 문서의 글 */
  content?: string;
  onUsed: (times: number) => void;
};

const useBoardApply = (template: TTemplate, { season, content, onUsed }: TOptions) => {
  const { CApplyTemplate } = useTemplateAPI();
  const applyDoc = useDocApply();
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, TBoardResult>>({});
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const toggle = (board: string) => setPicked((prev) => (prev.includes(board) ? prev.filter((one) => one !== board) : [...prev, board]));
  const note = (board: string, result: TBoardResult) => alive.current && setResults((prev) => ({ ...prev, [board]: result }));

  const apply = async () => {
    if (busy || !picked.length) return;
    setBusy(true);
    let done = 0;
    for (const board of picked) {
      note(board, { state: "busy" });
      try {
        if (template.kind === "boardPost") {
          // eslint-disable-next-line no-await-in-loop -- 한 보드씩 넣어 어디까지 들어갔는지 분명하게 한다
          const post = await applyDoc(template._id, board, content);
          note(board, { state: "done", made: post?._id ?? "", missing: 0 });
        } else {
          // eslint-disable-next-line no-await-in-loop -- 위와 같다
          const { form, people } = await CApplyTemplate<{ _id: string }>({
            params: { _id: template._id },
            data: { board, ...(season ? { season } : {}) },
          });
          note(board, { state: "done", made: form?._id ?? "", missing: people?.missing ?? 0 });
        }
        if (alive.current) setPicked((prev) => prev.filter((one) => one !== board));
        done += 1;
      } catch (err) {
        note(board, { state: "failed", reason: alertErrorText(err) });
      }
    }
    if (!alive.current) return;
    setBusy(false);
    if (done) onUsed(done);
  };

  return { picked, toggle, results, busy, apply };
};

export default useBoardApply;
