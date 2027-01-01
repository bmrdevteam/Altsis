/** 단추 태그로 바꾸기 어려운 칸(자리를 셈해 놓은 일정 등)을 단추처럼 쓰게 하는 속성: 누르기, Enter·Space, 초점 */
import { KeyboardEvent, SyntheticEvent } from "react";

export const pressProps = (onPress: () => void) => {
  const press = (e: SyntheticEvent) => {
    e.stopPropagation(); // 바깥 칸에도 누르기가 있다
    onPress();
  };
  return {
    role: "button",
    tabIndex: 0,
    onClick: press,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault(); // Space로 화면이 내려가지 않게
      press(e);
    },
  };
};
