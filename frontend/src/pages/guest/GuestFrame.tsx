/** 계정 없이 여는 화면의 머리: 학교, 활동 이름, 그 화면의 단추. 주소를 받은 사람만 보게 검색에는 나오지 않는다. */
import { ReactNode, useEffect } from "react";
import { useHidden } from "pages/share/useHeadTag";
import style from "./guest.module.scss";

type Props = { school: { name: string; logo: string | null }; title: string; actions?: ReactNode; children: ReactNode };

const GuestFrame = ({ school, title, actions, children }: Props) => {
  useHidden(true);
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
  return (
    <div className={style.page}>
      <header className={style.head}>
        {school.logo && <img src={school.logo} alt="" />}
        <div className={style.name}>
          <small>{school.name}</small>
          <h1>{title}</h1>
        </div>
        {actions}
      </header>
      <main className={style.body}>{children}</main>
    </div>
  );
};

export default GuestFrame;
