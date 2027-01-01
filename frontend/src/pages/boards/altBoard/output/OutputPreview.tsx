/** 응답을 쓰는 동안 옆에 보이는 문서. 답이 바뀔 때마다 채워지되, 글을 치는 손을 늦추지 않게 한 박자 뒤에 그린다. */
import { ComponentProps, useDeferredValue } from "react";
import { useTranslation } from "react-i18next";
import ActivityOutputView from "./ActivityOutputView";
import style from "./output.module.scss";

const OutputPreview = ({ data, ...props }: ComponentProps<typeof ActivityOutputView>) => {
  const { t } = useTranslation("forms");
  return (
    <aside className={`${style.desk} ${style.side}`} aria-label={t("output.document")}>
      <ActivityOutputView {...props} data={useDeferredValue(data)} />
    </aside>
  );
};

export default OutputPreview;
