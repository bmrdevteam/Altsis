/** 이 사람에게 보이는 템플릿 전부(나만·아카데미·전체). 한 번에 읽고 갈래와 언어는 화면에서 고른다. */
import { useCallback, useEffect, useRef, useState } from "react";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";

/** @param reloadKey 바뀌면 다시 읽는다. 읽는 동안에도 앞의 목록을 그대로 보인다 */
const useShelf = (reloadKey: number) => {
  const { RTemplates } = useTemplateAPI();
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    setFailed(false);
    try {
      const found = await RTemplates({ query: {} });
      if (mine === turn.current) setTemplates(found.templates);
    } catch {
      // 까닭은 목록 자리의 「다시 시도」가 대신한다.
      if (mine === turn.current) setFailed(true);
    }
  }, [RTemplates]);

  useEffect(() => {
    load();
    return () => {
      turn.current += 1;
    };
  }, [load, reloadKey]);

  /** 한 줄을 고치거나(고친 칸만) 뺀다(null) */
  const patch = useCallback(
    (id: string, next: Partial<TTemplate> | null) =>
      setTemplates((prev) => (prev ?? []).flatMap((one) => (one._id !== id ? [one] : next ? [{ ...one, ...next }] : []))),
    [],
  );
  return { templates, failed, load, patch };
};

export default useShelf;
