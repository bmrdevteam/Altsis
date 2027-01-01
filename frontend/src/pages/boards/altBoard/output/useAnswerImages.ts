import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { isFormImageAnswer } from "../formSpecialAnswer";

/** 서명·그림 답의 볼 수 있는 주소(문항 id → 주소). 받지 못한 그림은 빈칸으로 남는다 */
const useAnswerImages = (data: Record<string, any>): Record<string, string> => {
  const { FileAPI } = useAPIv2();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const wanted = JSON.stringify(
    Object.entries(data || {}).flatMap(([id, value]) => (isFormImageAnswer(value) && /^image\//.test(value.mimeType || "image/png") ? [[id, value.key, value.originalName]] : [])),
  );

  useEffect(() => {
    let stopped = false;
    const list: [string, string, string][] = JSON.parse(wanted);
    if (!list.length) return setUrls((now) => (Object.keys(now).length ? {} : now));
    Promise.all(
      list.map(([id, key, fileName]) =>
        FileAPI.RSignedUrlDocument({ query: { key, fileName, view: true } })
          .then(({ preSignedUrl }) => [id, preSignedUrl] as const)
          .catch(() => null),
      ),
    ).then((found) => !stopped && setUrls(Object.fromEntries(found.filter((one): one is readonly [string, string] => !!one))));
    return () => {
      stopped = true;
    };
    // FileAPI는 렌더마다 새로 만들어지므로 답이 바뀔 때만 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  return urls;
};

export default useAnswerImages;
