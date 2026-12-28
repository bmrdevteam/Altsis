import { useEffect, useMemo, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useEvaluationFileAPI from "hooks/useEvaluationFileAPI";
import { TFileCellItem, normalizeFileCellValue } from "editor/functions/fileCell";
import ParsedFileCell from "editor/parser/blocks/ParsedFileCell";
import { FileCellStoreContext, TFileCellStore } from "editor/parser/blocks/fileCellStore";

/** 서버(services/evaluationFiles.js)와 같은 한도 */
const EVALUATION_FILE_MAX = 10;

type Props = {
  enrollmentId: string;
  /** 평가 항목 이름 */
  label: string;
  value: unknown;
  /** 있으면 올리고 지울 수 있다. 올리거나 지우면 바로 부르고, 저장이 끝나면 풀린다. */
  onSave?: (items: TFileCellItem[]) => Promise<unknown>;
};

const keysOf = (items: TFileCellItem[]) => items.map((item) => item.key).join("\n");

/**
 * 수업 평가의 파일 칸. 다른 칸과 달리 「저장」을 기다리지 않고 올리자마자 저장한다.
 * 파일은 그 평가를 볼 수 있는 사람만 연다(enrollments/:id/evaluation/files).
 */
const EvaluationFileCell = ({ enrollmentId, label, value, onSave }: Props) => {
  const api = useEvaluationFileAPI();
  const apiRef = useRef(api);
  apiRef.current = api;
  /** 그릴 목록. round가 바뀌면 칸을 이 목록으로 다시 그린다. */
  const [shown, setShown] = useState(() => ({ items: normalizeFileCellValue(value), round: 0 }));
  /** 서버에 저장된 목록 */
  const stored = useRef(shown.items);
  const saving = useRef(0);
  /** 저장에 실패해 화면을 되돌린 뒤인지. 뒤이은 파일이 저장되면 화면을 다시 맞춘다. */
  const rolledBack = useRef(false);

  const show = (items: TFileCellItem[]) =>
    setShown(({ round }) => ({ items, round: round + 1 }));

  const givenKeys = keysOf(normalizeFileCellValue(value));
  useEffect(() => {
    // 평가를 다시 읽어 다른 파일이 왔을 때만 바꾼다. 이 칸이 저장한 값이거나 저장하는 중이면 그대로 둔다.
    if (saving.current > 0 || givenKeys === keysOf(stored.current)) return;
    stored.current = normalizeFileCellValue(value);
    show(stored.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [givenKeys]);

  const store = useMemo<TFileCellStore>(
    () => ({
      upload: async (file) => {
        const data = new FormData();
        data.append("file", file);
        return apiRef.current.CEvaluationFile({ params: { _id: enrollmentId }, query: { label }, data });
      },
      sign: async (item, view) => {
        const { preSignedUrl } = await apiRef.current.RSignedUrlEvaluationFile({
          params: { _id: enrollmentId },
          query: { label, key: item.key, fileName: item.originalName, view },
        });
        return preSignedUrl;
      },
    }),
    [enrollmentId, label],
  );

  const save = async (items: TFileCellItem[]) => {
    if (!onSave) return;
    saving.current += 1;
    try {
      await onSave(items);
      stored.current = items;
      if (rolledBack.current) {
        rolledBack.current = false;
        show(items);
      }
    } catch (err) {
      ALERT_ERROR(err);
      rolledBack.current = true;
      show(stored.current);
    } finally {
      saving.current -= 1;
    }
  };

  return (
    <FileCellStoreContext.Provider value={store}>
      <ParsedFileCell
        key={shown.round}
        value={shown.items}
        cell={{ maxFiles: EVALUATION_FILE_MAX }}
        onChange={onSave && save}
        compact
      />
    </FileCellStoreContext.Provider>
  );
};

export default EvaluationFileCell;
