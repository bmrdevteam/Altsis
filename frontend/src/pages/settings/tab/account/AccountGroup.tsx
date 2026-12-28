import { ReactNode, forwardRef, useId } from "react";
import accountStyle from "./account.module.scss";

type GroupProps = { title: string; children: ReactNode };

/** 설정 › 사용자 정보의 묶음: 제목 한 줄과 카드 한 장. 옛 주소로 들어오면 이 자리로 옮긴다(ref). */
export const AccountGroup = forwardRef<HTMLElement, GroupProps>(({ title, children }, ref) => {
  const titleId = useId();
  return (
    <section ref={ref} className={accountStyle.group} aria-labelledby={titleId}>
      <h3 id={titleId} className={accountStyle.group_title}>
        {title}
      </h3>
      <div className={accountStyle.card}>{children}</div>
    </section>
  );
});
AccountGroup.displayName = "AccountGroup";

type RowProps = { label: string; children?: ReactNode; action?: ReactNode };

/** 묶음 안의 한 줄: 이름, 값, 오른쪽 단추. */
export const AccountRow = ({ label, children, action }: RowProps) => (
  <div className={accountStyle.row}>
    <span className={accountStyle.label}>{label}</span>
    <span className={accountStyle.value}>{children}</span>
    {action && <div className={accountStyle.action}>{action}</div>}
  </div>
);
