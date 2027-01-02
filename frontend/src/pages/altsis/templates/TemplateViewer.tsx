import i18n from "i18n";
import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Svg from "assets/svg/Svg";
import useDialogFocus from "components/popup/useDialogFocus";
import useEscapeLayer from "components/popup/useEscapeLayer";
import { rememberTemplate, templatePath } from "components/template/page/templateLink";
import { useAuth } from "contexts/authContext";
import { catalogScenes, TCatalogTemplate } from "./catalog";
import { Sheet, SheetBody } from "./Sheet";
import TemplateCard from "./TemplateCard";
import style from "./templates.module.scss";

type Props = {
  template: TCatalogTemplate;
  /** 보드에 담긴 템플릿 */
  inside: TCatalogTemplate[];
  hrefOf: (key: string) => string;
  /** 앞뒤의 템플릿으로. -1이면 앞, 1이면 뒤 */
  onTurn: (step: number) => void;
  onClose: () => void;
};

/** 이 서버에 든 템플릿이면 앱에서 연다. 로그인하지 않았으면 로그인한 뒤에 열린다 */
const UseLink = ({ id }: { id: string }) => {
  const { currentUser } = useAuth();
  return (
    <Link className={style.use} to={currentUser ? templatePath(id) : "/login"} onClick={() => !currentUser && rememberTemplate(id)}>
      {i18n.t("pages:altsis.templates.use")}
    </Link>
  );
};

/** 템플릿 하나를 크게 본다: 문서, 응답 화면, 모인 결과. 보드면 담긴 것도 함께 */
const TemplateViewer = ({ template, inside, hrefOf, onTurn, onClose }: Props) => {
  const scenes = useMemo(() => catalogScenes(template), [template]);
  const [sceneKey, setSceneKey] = useState("");
  const scene = scenes.find(({ key }) => key === sceneKey) ?? scenes[0];
  const dialog = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const trapTab = useDialogFocus(dialog);
  useEscapeLayer(onClose);
  useEffect(() => void stage.current?.scrollTo?.(0, 0), [template, scene]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") onTurn(1);
    if (event.key === "ArrowLeft") onTurn(-1);
    trapTab(event);
  };
  return (
    <div ref={dialog} className={style.viewer} role="dialog" aria-modal="true" aria-label={template.title} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className={style.top}>
        <h2>{template.title}</h2>
        {scenes.length > 1 && (
          <div className={style.scenes} role="group" aria-label={i18n.t("common:template.view.name")}>
            {scenes.map(({ key, label }) => (
              <button key={key} type="button" aria-pressed={key === scene.key} onClick={() => setSceneKey(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {template._id && <UseLink id={template._id} />}
        <button type="button" className={style.close} aria-label={i18n.t("common:template.close")} onClick={onClose}>
          <Svg type="x" width="24px" height="24px" />
        </button>
      </header>
      <div ref={stage} className={style.stage}>
        <div className={style.middle}>
          <p>{template.description}</p>
          <Sheet>
            <SheetBody key={`${template.key}:${scene.key}`} scene={scene} />
          </Sheet>
          {inside.length > 0 && (
            <div className={style.grid}>
              {inside.map((one) => (
                <TemplateCard key={one.key} template={one} to={hrefOf(one.key)} />
              ))}
            </div>
          )}
        </div>
      </div>
      <button type="button" className={`${style.turn} ${style.turn_back}`} aria-label={i18n.t("pages:altsis.templates.previous")} onClick={() => onTurn(-1)}>
        <Svg type="chevronLeft" width="26px" height="26px" />
      </button>
      <button type="button" className={`${style.turn} ${style.turn_next}`} aria-label={i18n.t("pages:altsis.templates.next")} onClick={() => onTurn(1)}>
        <Svg type="chevronRight" width="26px" height="26px" />
      </button>
    </div>
  );
};

export default TemplateViewer;
