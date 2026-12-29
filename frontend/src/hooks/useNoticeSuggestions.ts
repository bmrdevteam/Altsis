import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAlter } from "contexts/alterContext";
import { useAuth } from "contexts/authContext";
import useAlterEnabled from "hooks/useAlterEnabled";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { isAlterStudent } from "pages/boards/altBoard/formAiPermission";
import type { TNotificationReceived } from "types/notification";
import { alterPlaceOf } from "utils/alterPlace";
import {
  loadNoticeSuggestions,
  mayHaveSuggestion,
  startNoticeSuggestion,
  suggestionAsk,
  type TNoticeSuggestion,
  type TNoticeSuggestions,
} from "utils/noticeSuggestion";

/**
 * 알림마다의 Alter 제안과 시작하기(종 메뉴·일정 패널 공용).
 * 알림 목록이 바뀌거나 Alter가 카드로 보낸·승인한 뒤 다시 읽는다.
 * @param notifications 지금 보이는 안 읽은 알림
 * @param active 목록이 보일 때만 읽는다
 */
const useNoticeSuggestions = (notifications: TNotificationReceived[], active = true) => {
  const { currentSchool, currentSeason, currentRegistration, currentUser } = useAuth();
  const { askAlter, openAlterConversation } = useAlter();
  const isStudent = isAlterStudent({ role: currentRegistration?.role, user: currentUser, schoolId: currentSchool?._id });
  const enabled = useAlterEnabled() && !isStudent;
  const place = alterPlaceOf({ school: currentSchool, season: currentSeason, registration: currentRegistration });
  const [suggestions, setSuggestions] = useState<TNoticeSuggestions>({});
  const [busyId, setBusyId] = useState("");

  const ids = useMemo(() => notifications.filter(mayHaveSuggestion).map((one) => one._id).join(","), [notifications]);
  const ticket = useRef(0);
  const loadRef = useRef(async () => {});
  loadRef.current = async () => {
    const mine = ++ticket.current; // 늦게 온 앞 답이 새 답을 덮지 않게
    if (!enabled || !active || !place || !ids) return setSuggestions({});
    // 제안은 덤이라, 읽지 못해도 알림 목록에는 아무것도 띄우지 않는다.
    const next = await loadNoticeSuggestions(place).catch(() => ({}));
    if (mine === ticket.current) setSuggestions(next);
  };
  useEffect(() => {
    void loadRef.current();
  }, [ids, enabled, active, place]);
  useEffect(() => onAlterRefresh("boards", () => void loadRef.current()), []);

  const start = useCallback(
    async (notification: TNotificationReceived, suggestion: TNoticeSuggestion) => {
      const text = suggestionAsk(notification, suggestion);
      if (suggestion.entity) return askAlter({ text, notice: suggestion.entity });
      setBusyId(notification._id);
      try {
        const conversationId = await startNoticeSuggestion(notification._id, place, text);
        // 그 사이 다 냈거나 처리됐으면 카드 대신 제안을 다시 읽는다(단추가 사라진다).
        if (conversationId) openAlterConversation(conversationId);
        else await loadRef.current();
      } catch (err) {
        ALERT_ERROR(err);
      } finally {
        setBusyId("");
      }
    },
    [askAlter, openAlterConversation, place]
  );

  return { suggestions, start, busyId };
};

export default useNoticeSuggestions;
