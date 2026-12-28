import { useEffect, useState } from "react";
import useDocSettingAPI from "hooks/useDocSettingAPI";
import { TDocSetting } from "types/docSettings";

/** 학교의 번호 규칙과 서명. 학교 관리자가 아니면 읽을 수 없고, 그때는 없는 채로 둔다(날짜와 번호 자리는 그래도 넣을 수 있다). */
export const useDocSetting = (school?: string) => {
  const { RDocSetting } = useDocSettingAPI();
  const [setting, setSetting] = useState<TDocSetting | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSetting(null);
    if (school) {
      RDocSetting(school)
        .then((next) => !cancelled && setSetting(next))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
    // API 객체는 그릴 때마다 새로 만들어진다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school]);

  return { setting, setSetting };
};
