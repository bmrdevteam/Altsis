/**
 * 스타일의 작은 표지. 고르는 자리(Alter 설정 카드)에서 스타일을 알아보게 하는 그림이고, 실제 쪽은 render/가 그린다.
 * 스타일을 더하면 여기에도 한 줄 더한다.
 */
import type { TStyleId } from "./drawSample";

/** 바탕, 글자, 그림(160×90) */
const COVERS: Readonly<Partial<Record<TStyleId, readonly [ground: string, ink: string, art: string]>>> = {
  indigo: ["#14305c", "#fff", '<path d="M0 90L70 48 110 70 160 30V90z" style="fill:#1f4e93"/><path d="M60 90L120 60 160 76V90z" style="fill:#5b9be6"/>'],
  dancheong: ["#fff", "#1f6353", '<rect x="0" y="0" width="160" height="7" style="fill:#1f6353"/><rect x="0" y="7" width="160" height="3" style="fill:#dfa032"/><rect x="0" y="10" width="160" height="3" style="fill:#a63d2f"/><rect x="0" y="84" width="160" height="6" style="fill:#1f6353"/>'],
  porcelain: ["#edf0f5", "#2a3f6e", '<circle cx="124" cy="50" r="25" style="fill:#fff"/><rect x="116" y="22" width="16" height="5" style="fill:#fff"/><path d="M112 48q12 -9 24 0" style="fill:none" stroke="#2f4f96" stroke-width="1.6"/>'],
  apricot: ["#ffd9c2", "#3b2340", '<circle cx="138" cy="18" r="26" style="fill:#ff8a66"/><circle cx="112" cy="84" r="20" style="fill:#ffc24d"/><circle cx="150" cy="76" r="18" style="fill:#7fc3b1"/>'],
  grid: ["#fff", "#111", '<rect x="0" y="0" width="160" height="5" style="fill:#111"/><rect x="110" y="34" width="36" height="40" style="fill:#d9331a"/><rect x="98" y="5" width="2" height="85" style="fill:#111"/>'],
  ink: ["#fff", "#1a1a1a", '<rect x="4" y="4" width="152" height="82" style="fill:none" stroke="#1a1a1a" stroke-width="1.5"/><rect x="8" y="8" width="144" height="74" style="fill:none" stroke="#8c8c8c" stroke-width=".8"/>'],
  chalk: ["#25483c", "#f4f3ea", '<rect x="0" y="0" width="160" height="90" style="fill:none" stroke="#a8753f" stroke-width="8"/><path d="M104 68l16-30 16 30z M120 38v30" style="fill:none" stroke="#ffe07a" stroke-width="2.4" stroke-linejoin="round"/><path d="M18 60q24 5 56-1" style="fill:none" stroke="#a5d8f3" stroke-width="2.4" stroke-linecap="round"/>'],
  note: ["#fffdf3", "#2c2a26", '<rect x="0" y="12" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="23" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="34" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="45" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="56" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="67" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="78" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="0" y="89" width="160" height="0.8" style="fill:#cfe0ee"/><rect x="13" y="0" width="1.4" height="90" style="fill:#f0a3a3"/><rect x="108" y="42" width="34" height="34" style="fill:#ffe88a" transform="rotate(6 125 59)"/>'],
  scrap: ["#e0c9a4", "#33291d", '<g transform="rotate(7 122 48)"><rect x="100" y="22" width="46" height="54" style="fill:#fff"/><rect x="104" y="26" width="38" height="36" style="fill:#a9d8e6"/><path d="M104 62V50q18-12 38 0v12z" style="fill:#7cb06b"/><rect x="112" y="16" width="22" height="9" style="fill:#f3b93f" opacity=".85"/></g>'],
  riso: ["#fdfcf7", "#2336b8", '<circle cx="122" cy="36" r="30" style="fill:#ff6b8b"/><path d="M96 90L128 30 160 90z" style="fill:#ffd84d;mix-blend-mode:multiply"/>'],
  press: ["#f7f3ea", "#1c1a17", '<rect x="8" y="7" width="144" height="1.6" style="fill:#1c1a17"/><rect x="8" y="82" width="144" height="1.2" style="fill:#1c1a17"/><rect x="102" y="20" width="48" height="30" style="fill:#d8cfbb"/><rect x="102" y="56" width="48" height="1.6" style="fill:#a59d8b"/><rect x="102" y="61" width="48" height="1.6" style="fill:#a59d8b"/><rect x="102" y="66" width="48" height="1.6" style="fill:#a59d8b"/><rect x="102" y="71" width="48" height="1.6" style="fill:#a59d8b"/><rect x="102" y="76" width="48" height="1.6" style="fill:#a59d8b"/>'],
  forest: ["#dff1ee", "#1f3529", '<circle cx="130" cy="20" r="10" style="fill:#f6bd4b"/><path d="M0 90V66q40-18 80-6t80-10V90z" style="fill:#7fb594"/><path d="M0 90V78q50-14 90-4t70-4V90z" style="fill:#2c6b4c"/>'],
  patch: ["#fff", "#233041", '<rect x="98" y="0" width="34" height="38" style="fill:#f2c14e"/><rect x="132" y="0" width="28" height="24" style="fill:#2f5d8c"/><rect x="132" y="24" width="28" height="40" style="fill:#d9566b"/><rect x="98" y="38" width="34" height="28" style="fill:#9bb887"/><rect x="98" y="66" width="62" height="24" style="fill:#8a6ea0"/>'],
  night: ["#16142f", "#f6f2ff", '<circle cx="132" cy="24" r="12" style="fill:#ffe7ad"/><circle cx="100" cy="16" r="0.9" style="fill:#fff"/><circle cx="112" cy="48" r="1.2" style="fill:#fff"/><circle cx="148" cy="56" r="0.8" style="fill:#fff"/><circle cx="90" cy="72" r="1" style="fill:#fff"/><circle cx="26" cy="14" r="0.8" style="fill:#fff"/><circle cx="64" cy="76" r="0.9" style="fill:#fff"/><circle cx="152" cy="40" r="1" style="fill:#fff"/><path d="M0 90V82q50-10 160-2V90z" style="fill:#322e60"/>'],
  jelly: ["#e3f6ec", "#1c3a2b", '<circle cx="140" cy="68" r="24" style="fill:#ff8585"/><circle cx="110" cy="80" r="16" style="fill:#5cb4ff"/><circle cx="146" cy="24" r="13" style="fill:#ffc629"/>'],
  arcade: ["#ffe14d", "#141414", '<rect x="0" y="0" width="160" height="12" style="fill:#141414"/><rect x="0" y="12" width="8" height="4" style="fill:#141414"/><rect x="8" y="16" width="8" height="4" style="fill:#141414"/><rect x="16" y="12" width="8" height="4" style="fill:#141414"/><rect x="24" y="16" width="8" height="4" style="fill:#141414"/><rect x="32" y="12" width="8" height="4" style="fill:#141414"/><rect x="40" y="16" width="8" height="4" style="fill:#141414"/><rect x="48" y="12" width="8" height="4" style="fill:#141414"/><rect x="56" y="16" width="8" height="4" style="fill:#141414"/><rect x="64" y="12" width="8" height="4" style="fill:#141414"/><rect x="72" y="16" width="8" height="4" style="fill:#141414"/><rect x="80" y="12" width="8" height="4" style="fill:#141414"/><rect x="88" y="16" width="8" height="4" style="fill:#141414"/><rect x="96" y="12" width="8" height="4" style="fill:#141414"/><rect x="104" y="16" width="8" height="4" style="fill:#141414"/><rect x="112" y="12" width="8" height="4" style="fill:#141414"/><rect x="120" y="16" width="8" height="4" style="fill:#141414"/><rect x="128" y="12" width="8" height="4" style="fill:#141414"/><rect x="136" y="16" width="8" height="4" style="fill:#141414"/><rect x="144" y="12" width="8" height="4" style="fill:#141414"/><rect x="152" y="16" width="8" height="4" style="fill:#141414"/><rect x="114" y="42" width="30" height="30" style="fill:#2b3fe0" stroke="#141414" stroke-width="3"/>'],
  study: ["#f7f1f1", "#8a1f3d", '<rect x="92" y="58" width="64" height="3" style="fill:#3a1420"/><rect x="98" y="24" width="9" height="34" style="fill:#8a1f3d"/><rect x="109" y="18" width="11" height="40" style="fill:#d8a25a"/><rect x="122" y="28" width="8" height="30" style="fill:#6d595e"/><rect x="132" y="21" width="12" height="37" style="fill:#3a1420"/>'],
  window: ["#f1efff", "#2b2370", '<rect x="96" y="22" width="52" height="46" style="fill:#fff" stroke="#2b2370" stroke-width="2.4"/><rect x="96" y="22" width="52" height="11" style="fill:#ff9cc2" stroke="#2b2370" stroke-width="2.4"/><circle cx="103" cy="27.5" r="2" style="fill:#2b2370"/><rect x="104" y="42" width="24" height="16" style="fill:#ffd64a"/>'],
};

export const hasCover = (id: string): id is TStyleId => Object.hasOwn(COVERS, id);

const LookCover = ({ id }: { id: TStyleId }) => {
  const [ground, ink, art] = COVERS[id] ?? ["none", "currentColor", ""];
  return (
    <svg viewBox="0 0 160 90" aria-hidden focusable="false">
      <rect width="160" height="90" style={{ fill: ground }} />
      <g dangerouslySetInnerHTML={{ __html: art }} />
      <g style={{ fill: ink }}>
        <rect x="18" y="34" width="66" height="8" rx="1" />
        <rect x="18" y="48" width="44" height="4" rx="1" opacity=".6" />
      </g>
    </svg>
  );
};

export default LookCover;
