import { useEffect, useState } from "react";
import useSourceFileAPI from "hooks/useSourceFileAPI";

/** 활동에 올린 글 파일(.md)의 내용. key가 없으면 받지 않는다. */
const useFormFileText = (key?: string): { text: string | null; failed: boolean } => {
  const { RFormFile } = useSourceFileAPI();
  const [state, setState] = useState<{ key?: string; text: string | null; failed: boolean }>({ text: null, failed: false });
  useEffect(() => {
    if (!key) return undefined;
    let stopped = false;
    RFormFile(key)
      .then((bytes) => new Blob([bytes]).text())
      .then(
        (text) => !stopped && setState({ key, text, failed: false }),
        (error) => {
          console.error(error);
          if (!stopped) setState({ key, text: null, failed: true });
        }
      );
    return () => {
      stopped = true;
    };
  }, [RFormFile, key]);
  return state.key === key ? state : { text: null, failed: false };
};

export default useFormFileText;
