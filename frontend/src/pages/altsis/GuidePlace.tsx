import { useLocation } from "react-router-dom";
import Guide from "pages/guide/Index";
import { GUIDE_DOC_QUERY } from "pages/guide/guidePath";
import AltsisPages from "./Index";

/** 안내 자리(/guide). 문서를 가리키는 주소(?doc=)면 그 문서를, 아니면 Altsis 페이지를 연다 */
const GuidePlace = () => (new URLSearchParams(useLocation().search).has(GUIDE_DOC_QUERY) ? <Guide /> : <AltsisPages />);

export default GuidePlace;
