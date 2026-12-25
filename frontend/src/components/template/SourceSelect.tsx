/**
 * @file 「내용 바꾸기」에서 다시 담을 원본 고르기(#2818): 지금의 활동·양식 가운데 템플릿과 같은 종류의 것 하나.
 * 무엇이 있는지는 부르는 쪽이 읽어 준다(보드 활동 화면은 그 보드의 활동, 양식 관리는 같은 종류의 양식).
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TTemplateContent } from "types/template";
import style from "./template.module.scss";

export type TTemplateSource = { _id: string; title: string };

type Props = {
  /** 고를 수 있는 원본들. 창이 열릴 때 한 번 읽는다 */
  load: () => Promise<TTemplateSource[]>;
  onChange: (content: TTemplateContent | null) => void;
};

const SourceSelect = ({ load, onChange }: Props) => {
  const { t } = useTranslation("common");
  /** null이면 불러오는 중 */
  const [sources, setSources] = useState<TTemplateSource[] | null>(null);
  const [picked, setPicked] = useState("");
  const loader = useRef(load);

  useEffect(() => {
    let alive = true;
    loader
      .current()
      .then((found) => {
        if (alive) setSources(found);
      })
      .catch((err) => {
        if (!alive) return;
        setSources([]);
        ALERT_ERROR(err);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (sources === null)
    return <div className={style.itemMeta}>{t("template.loading")}</div>;
  return (
    <select
      className={style.search}
      value={picked}
      aria-label={t("template.pickSource")}
      onChange={(e) => {
        setPicked(e.target.value);
        onChange(e.target.value ? { source: e.target.value } : null);
      }}
    >
      <option value="">{t("template.pickSource")}</option>
      {sources.map((source) => (
        <option key={source._id} value={source._id}>
          {source.title}
        </option>
      ))}
    </select>
  );
};

export default SourceSelect;
