/** 소유자의 「공개 템플릿」 화면. 목록과 올리기는 PublicTemplates가 맡는다 */
import OwnerMenu from "pages/owner/OwnerMenu";
import PublicTemplates from "pages/owner/academies/starter/PublicTemplates";

const OwnerTemplates = () => (
  <OwnerMenu current="templates">
    <PublicTemplates />
  </OwnerMenu>
);

export default OwnerTemplates;
