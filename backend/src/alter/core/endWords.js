/**
 * 사용자 말에 끝 시각이나 길이가 있는가: "4시까지", "3~4시", "3시부터 5시", "2시간", "한 시간", "30분 동안", "끝".
 * 일정 도구(정하지 않은 끝 시각을 모델에게 알림)와 답 점검(빠뜨렸을 때 한 줄)이 같은 기준을 쓴다.
 */
export const END_WORDS = /까지|부터|~|～|\d\s*[-–]\s*\d|끝|종료|동안|(?:\d+|한|두|세|네|반)\s*시간(?!\s*(?:전|후|뒤))|\d+\s*분(?!\s*(?:전|후|뒤))|until|till|\bto\s+\d|for\s+\d+\s*(?:hour|min)/i;

export const saidEndTime = (message = "") => END_WORDS.test(String(message || ""));

/** 분을 "1시간", "90분" 꼴로. */
export const lengthWords = (minutes) => (minutes % 60 === 0 ? `${minutes / 60}시간` : `${minutes}분`);
