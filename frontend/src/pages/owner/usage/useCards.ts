/** 표 대신 카드로 볼 너비인가. 왼쪽 메뉴를 빼면 여섯 칸짜리 표가 이보다 좁은 화면에는 들어가지 않는다. */
import useMediaQuery from "hooks/useMediaQuery";

const useCards = () => useMediaQuery("(max-width: 1100px)");

export default useCards;
