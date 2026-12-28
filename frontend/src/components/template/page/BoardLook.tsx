/** 보드 템플릿으로 만든 보드의 첫 모습: 커버 색, 이름, 담긴 활동과 문서 */
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { GROUP_ICON } from "components/template/templateGroups";
import { templateTraits, traitChipLabel } from "components/template/templateTraits";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import style from "./page.module.scss";

/** 보드에 담긴 활동에는 분류가 없다 */
const ACTIVITY_ICON = "editNote";
const listOf = (value: unknown): any[] => (Array.isArray(value) ? value : []);

const Tile = ({ icon, title, sub }: { icon: string; title: string; sub: string }) => (
  <li>
    <Svg type={icon} width="20px" height="20px" />
    <span>
      <strong>{title}</strong>
      {sub && <small>{sub}</small>}
    </span>
  </li>
);

const BoardLook = ({ payload }: { payload: any }) => {
  const { t } = useTranslation("common");
  const activities = listOf(payload?.activities);
  const posts = listOf(payload?.posts);
  const subOf = (activity: any) =>
    templateTraits("boardActivity", activity)
      .filter(({ chip }) => chip)
      .map(traitChipLabel)
      .join(" · ") || String(activity.description || "");
  return (
    <div className={style.board}>
      <div className={style.cover} style={{ background: resolveBoardCoverColor(payload?.coverColor, payload?.name) }} />
      <h4>{payload?.name}</h4>
      {payload?.description && <p>{payload.description}</p>}
      {activities.length > 0 && (
        <section>
          <h5>{t("template.board.activities")}</h5>
          <ul>
            {activities.map((one, i) => (
              <Tile key={i} icon={ACTIVITY_ICON} title={one.title} sub={subOf(one)} />
            ))}
          </ul>
        </section>
      )}
      {posts.length > 0 && (
        <section>
          <h5>{t("template.board.posts")}</h5>
          <ul>
            {posts.map((one, i) => (
              <Tile key={i} icon={GROUP_ICON.boardPost} title={one.title} sub={String(one.category || "")} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default BoardLook;
