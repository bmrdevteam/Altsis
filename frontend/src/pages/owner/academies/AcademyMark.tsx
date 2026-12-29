/** 학원의 이름표: 이름 앞 두 글자를 학원마다 정해진 색 위에. 색은 채팅의 기본 프로필 그림과 같은 짝을 쓴다. */
import { avatarInitials, avatarTint } from "utils/avatarFallback";
import style from "style/pages/owner/academy.module.scss";

const HANGUL = /^[\uac00-\ud7a3]/;

/** 학원 이름은 「…학교」로 끝나는 것이 많아, 사람 이름과 달리 앞 두 글자를 쓴다 */
const markText = (name = "") =>
  HANGUL.test(name.trim()) ? name.trim().slice(0, 2) : avatarInitials(name);

type Props = { academy: { academyId?: string; academyName?: string } };

const AcademyMark = ({ academy }: Props) => {
  const [background, color] = avatarTint(academy.academyId);
  return (
    <span className={style.mark} style={{ background, color }} aria-hidden="true">
      {markText(academy.academyName)}
    </span>
  );
};

export default AcademyMark;
