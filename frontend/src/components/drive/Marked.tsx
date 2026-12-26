/** 글에서 찾은 말을 도드라지게 한다. 대소문자는 가리지 않는다. */
const Marked = ({ text, q }: { text: string; q: string }) => {
  const word = q.trim().replace(/\s+/g, " ");
  if (!word) return <>{text}</>;
  const parts = text.split(new RegExp(`(${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i"));
  // 묶음 하나로 나누면 홀수 자리가 찾은 말이다
  return <>{parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>;
};

export default Marked;
