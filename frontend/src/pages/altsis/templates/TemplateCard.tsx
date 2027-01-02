import { useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { catalogScenes, TCatalogTemplate } from "./catalog";
import { SheetBody, SheetThumb } from "./Sheet";
import style from "./templates.module.scss";

export const useCover = (template: TCatalogTemplate) => {
  const cover = useMemo(() => catalogScenes(template)[0], [template]);
  return useCallback(() => <SheetBody scene={cover} />, [cover]);
};

type Props = { template: TCatalogTemplate; to: string };

/** 표지와 이름. 어디를 눌러도 열린다 */
const TemplateCard = ({ template, to }: Props) => (
  <article className={style.card}>
    <div className={style.tray}>
      <SheetThumb draw={useCover(template)} />
    </div>
    <h3>
      <Link to={to}>{template.title}</Link>
    </h3>
  </article>
);

export default TemplateCard;
