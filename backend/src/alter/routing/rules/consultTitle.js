/** 상담 일정의 제목인가. 알림의 「준비할 것」 제안(services/alterNoticeSuggest.js)이 쓴다. */
export const isConsultTitle = (title) => /상담|면담|\bcounsel(?:l?ing)?\b|\bparent[- ]teacher\b/i.test(String(title || ""));
