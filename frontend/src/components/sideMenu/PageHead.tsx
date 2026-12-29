/**
 * 관리 화면의 제목 줄과 그 옆 단추.
 * 단추는 내용 쪽 화면이 가지므로, 화면 안에서 <PageActions>로 감싸면 제목 옆으로 옮겨 그린다.
 * count는 제목 바로 뒤에 붙는 개수다.
 * 제목 줄이 없는 곳(시험, 다른 화면)에서는 있던 자리에 그린다.
 */
import { createContext, ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";
import Svg from "assets/svg/Svg";
import style from "./sideMenu.module.scss";

/** undefined: 제목 줄이 없다 · null: 아직 그리는 중 */
const ActionSlot = createContext<HTMLElement | null | undefined>(undefined);

export const PageActions = ({ count, children }: { count?: number; children?: ReactNode }) => {
  const slot = useContext(ActionSlot);
  const content = (
    <>
      {count !== undefined && <span className={style.headCount}>{count}</span>}
      {children}
    </>
  );
  if (slot === undefined) return <div className={style.actions}>{content}</div>;
  return slot ? createPortal(content, slot) : null;
};

type Props = {
  title: string;
  /** 있으면(휴대폰) 제목이 메뉴로 돌아가는 단추가 된다 */
  onBack?: () => void;
  backLabel?: string;
  children: ReactNode;
};

const PageHead = ({ title, onBack, backLabel, children }: Props) => {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <ActionSlot.Provider value={slot}>
      <div className={style.head}>
        {onBack ? (
          <button type="button" className={style.back} aria-label={backLabel} onClick={onBack}>
            <Svg type="chevronLeft" width="24px" height="24px" />
            <h2 className={style.title}>{title}</h2>
          </button>
        ) : (
          <h2 className={style.title}>{title}</h2>
        )}
        <div className={style.actions} ref={setSlot} />
      </div>
      {children}
    </ActionSlot.Provider>
  );
};

export default PageHead;
