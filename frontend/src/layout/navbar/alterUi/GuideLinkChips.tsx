import i18n from "i18n";
import { useAppNavigate } from "hooks/useAppNavigate";
import {
  guideLinkName,
  normalizeClientGuideLinks,
  type TAlterGuideLink,
} from "./normalizeGuideLinks";
import { useContext } from "react";
import { SideViewContext } from "./sideView";
import { rememberCarriedAsk } from "./carriedAsk";
import style from "../Alter.module.scss";

type Props = {
  links?: TAlterGuideLink[] | null;
};

const GuideLinkChips = ({ links }: Props) => {
  const navigate = useAppNavigate();
  const side = useContext(SideViewContext);
  // 참고한 웹 자료는 오른쪽 칸에 모인다. 칸이 없거나 결과를 보는 동안에는 답 아래에 둔다.
  const items = normalizeClientGuideLinks(links).filter((link) => link.kind !== "web" || !side.host || side.owner);
  if (items.length === 0) return null;

  return (
    <div className={style.guideLinkRow} role="group" aria-label={i18n.t("alter:guide.shortcuts")}>
      {items.map((link) =>
        link.kind === "web" ? (
          <a
            key={`${link.kind}:${link.path}`}
            className={style.guideLinkChip}
            href={link.path}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link.title}
          </a>
        ) : (
          <button
            key={`${link.kind}:${link.path}`}
            type="button"
            className={`${style.guideLinkChip} ${
              link.kind === "guide" ? style.guideLinkChipGuide : ""
            }`}
            onClick={() => {
              // 그 화면에서 이어 갈 요청이면 적어 두어, 도착한 화면의 Alter 입력란에 채운다(#808).
              if (link.ask) rememberCarriedAsk(link.path, link.ask);
              navigate(link.path);
            }}
          >
            {guideLinkName(link)}
          </button>
        )
      )}
    </div>
  );
};

export default GuideLinkChips;
