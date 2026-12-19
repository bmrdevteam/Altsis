/**
 * /alter/open/:id — 밖의 AI 앱(MCP)이 만든 초안을 여는 주소. 초안은 확인 카드로 내 Alter 대화에 놓여 있고,
 * 이 주소는 그 대화를 Alter 창에 열고 홈으로 간다. 저장은 카드에서 확인을 눌러야 된다(backend routes/alterMcpHandler.js).
 */
import { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { useAlterOptional } from "contexts/alterContext";
import { homeSchoolId } from "utils/lastContext";
import { rememberDraft } from "./pendingConsent";

const OpenAlterDraft = () => {
  const { id = "" } = useParams<{ id: string }>();
  const { currentUser, currentSchool } = useAuth();
  const alter = useAlterOptional();

  useEffect(() => {
    if (currentUser && id) alter?.openAlterConversation(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?._id, id]);

  if (!currentUser) {
    if (id) rememberDraft(id);
    return <Navigate to="/login" replace />;
  }
  const schoolId = homeSchoolId(currentUser, currentSchool);
  return <Navigate to={schoolId ? `/${currentUser.academyId}/${schoolId}/` : "/"} replace />;
};

export default OpenAlterDraft;
