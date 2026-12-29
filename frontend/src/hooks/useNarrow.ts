/** 휴대폰 너비인가. 드라이브와 표(tableV2)의 카드 보기가 함께 쓴다. drive.module.scss의 전환 너비와 같다. */
import useMediaQuery from "./useMediaQuery";

const useNarrow = () => useMediaQuery("(max-width: 768px)");

export default useNarrow;
