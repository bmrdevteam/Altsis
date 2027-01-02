/**
 * 활동 카드의 제목. 누르면 오른쪽 단추 가운데 지금 가장 먼저 할 일을 연다.
 * 단추가 제목과 그 아래 줄을 다 덮어, 제목 글자가 아닌 자리를 눌러도 열린다.
 */
import style from "./altBoard.module.scss";

type Props = {
  title: string;
  /** 할 수 있는 일을 먼저 할 차례대로. 못 하는 것은 비워 둔다 */
  actions: ((() => void) | false | undefined)[];
};

const FormCardTitle = ({ title, actions }: Props) => {
  const open = actions.find(Boolean) || undefined;
  if (!open) return <div className={style.formCardTitle}>{title}</div>;
  return (
    <button type="button" className={`${style.formCardTitle} ${style.formCardTitleBtn}`} onClick={open}>
      {title}
    </button>
  );
};

export default FormCardTitle;
