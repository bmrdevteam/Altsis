/** @file 학교의 문서번호 규칙·서명 API. 학교 관리자만 쓸 수 있다. 바꾼 뒤에는 늘 새 설정 전체를 받는다. */
import useDatabase from "hooks/useDatabase";
import { TDocNoRule, TDocSetting } from "types/docSettings";

export default function useDocSettingAPI() {
  const database = useDatabase();
  const signs = (params: Record<string, string>) => `doc-settings/signs?${new URLSearchParams(params).toString()}`;

  return {
    RDocSetting: (school: string): Promise<TDocSetting> => database.R({ location: `doc-settings?school=${encodeURIComponent(school)}` }),
    UDocNumber: (school: string, rule: TDocNoRule, next?: number): Promise<TDocSetting> =>
      database.U({ location: "doc-settings/number", data: { school, rule, ...(next === undefined ? {} : { next }) } }),
    CDocSign: (school: string, label: string, file: File, replace = false): Promise<TDocSetting> => {
      const data = new FormData();
      data.append("file", file);
      return database.C({ location: signs({ school, label, ...(replace ? { replace: "1" } : {}) }), data }) as Promise<TDocSetting>;
    },
    UDocSign: (school: string, label: string, height: number): Promise<TDocSetting> =>
      database.U({ location: "doc-settings/signs", data: { school, label, height } }),
    DDocSign: (school: string, label: string): Promise<TDocSetting> => database.D({ location: signs({ school, label }) }) as Promise<TDocSetting>,
  };
}
