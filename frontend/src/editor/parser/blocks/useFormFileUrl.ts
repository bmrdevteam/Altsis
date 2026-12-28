import { useEffect, useState } from "react";
import { TFileCellItem } from "../../functions/fileCell";
import useFileCellStore from "./fileCellStore";

/** 파일 칸의 파일을 화면에 보일 짧은 열람 주소. 받는 중이면 url이 null이다. */
const useFormFileUrl = (item: TFileCellItem) => {
  const store = useFileCellStore();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUrl(null);
    setFailed(false);
    let cancelled = false;
    store
      .sign(item, true)
      .then((signed) => {
        if (!cancelled) setUrl(signed);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        console.error("Failed to sign form file URL:", err);
      });
    return () => {
      cancelled = true;
    };
    // store는 렌더마다 새로 만들어지므로 키로만 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key, item.originalName]);

  return { url, failed };
};

export default useFormFileUrl;
