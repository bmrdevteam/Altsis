/**
 * @file 꾸러미의 「내용 바꾸기」(#2818): 지금 학교의 설정을 읽어 담을 것을 다시 고르게 한다.
 * 고르기는 「꾸러미 만들기」와 같은 것(PackContentPicker)이고, 학교의 설정은 부르는 쪽이 읽어 준다(load).
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TTemplateContent } from "types/template";
import PackContentPicker, { TPackSource } from "./PackContentPicker";
import style from "./template.module.scss";

type Props = {
  /** 지금 학교의 기록 양식·학기(평가 항목)·양식. 창이 열릴 때 한 번 읽는다 */
  load: () => Promise<TPackSource>;
  onChange: (content: TTemplateContent | null) => void;
};

const PackEditContent = ({ load, onChange }: Props) => {
  const { t } = useTranslation("common");
  /** null이면 불러오는 중, false면 읽지 못했다 */
  const [source, setSource] = useState<TPackSource | false | null>(null);
  const loader = useRef(load);

  useEffect(() => {
    let alive = true;
    loader
      .current()
      .then((found) => {
        if (alive) setSource(found);
      })
      .catch((err) => {
        if (!alive) return;
        setSource(false);
        ALERT_ERROR(err);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!source)
    return (
      <div className={style.itemMeta}>
        {source === null ? t("template.loading") : t("template.loadFailed")}
      </div>
    );
  return <PackContentPicker {...source} onChange={onChange} />;
};

export default PackEditContent;
