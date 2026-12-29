/** 보는 자리를 고르는 줄. 그림이 없는 자리는 그 모습을 줄여 그린다. 한 자리뿐이면 비워 둔다 */
import { useTranslation } from "react-i18next";
import type { TScene } from "./scenes";
import style from "./page.module.scss";

const SceneThumb = ({ scene }: { scene: TScene }) =>
  scene.art ? (
    // 앱이 가진 그림이다(사용자가 쓴 글이 섞이지 않는다)
    <i aria-hidden dangerouslySetInnerHTML={{ __html: scene.art }} />
  ) : (
    <i aria-hidden ref={(node) => node?.setAttribute("inert", "")}>
      <span className={style.mini}>{scene.body()}</span>
    </i>
  );

type Props = { scenes: TScene[]; current?: string; onPick: (key: string) => void };

const SceneStrip = ({ scenes, current, onPick }: Props) => {
  const { t } = useTranslation("common");
  return (
    <div className={style.looks} role="group" aria-label={t("template.view.name")}>
      {scenes.length > 1 &&
        scenes.map((scene) => (
          <button key={scene.key} type="button" aria-pressed={scene.key === current} title={scene.label} onClick={() => onPick(scene.key)}>
            <SceneThumb scene={scene} />
            <span>{scene.label}</span>
          </button>
        ))}
    </div>
  );
};

export default SceneStrip;
