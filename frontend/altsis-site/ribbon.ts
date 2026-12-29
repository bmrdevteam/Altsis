/** 첫 화면 뒤의 두 고리(로고). 고른 키의 고리가 밝아지고 빛이 띠를 따라 흐른다. Ctrl이면 두 고리가 만나는 자리에 별이 켜진다. */
const RINGS = [
  { x: 410, y: 410, from: "#2fb3a6", to: "#1f9488", side: -1, turn: 1 },
  { x: 630, y: 610, from: "#ffb020", to: "#ef9a00", side: 1, turn: -1 },
];
/** 로고(1024칸)에서 고리 하나의 반 너비, 모서리, 띠의 굵기 */
const HALF = 210;
const CORNER = 110;
const BAND = 112;
const LENGTH = 8 * (HALF - CORNER) + 2 * Math.PI * CORNER;
const GROUND = "#0b4a47";
const LIT: Record<string, [number, number, number]> = { alt: [1, 0.3, 0], shift: [0.3, 1, 0], ctrl: [1, 1, 1] };
/** 처음 그려지는 시간(초) */
const DRAW = 1.5;

export const startRibbon = (canvas: HTMLCanvasElement, logo: SVGElement, hero: HTMLElement) => {
  let time = 0;
  let spin = 0;
  let want = LIT.alt;
  const lit = [1, 1, 0];

  const draw = (dt: number) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [width, height] = [hero.clientWidth, hero.clientHeight];
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    time += dt;
    // 멈춘 화면에서는 다 그려진 모습으로
    if (!dt && !time) time = 9;
    want.forEach((goal, i) => {
      lit[i] += (goal - lit[i]) * (dt ? 1 - Math.exp(-dt * 3.5) : 1);
    });
    spin += dt * (0.5 + lit[2]);

    const heroBox = hero.getBoundingClientRect();
    const logoBox = logo.getBoundingClientRect();
    const unit = logoBox.width / 1024;
    const [left, top] = [logoBox.left - heroBox.left, logoBox.top - heroBox.top];
    /** 내려갈수록 두 고리가 벌어진다 */
    const apart = Math.min(1, Math.max(0, -heroBox.top / 700));
    const centers = RINGS.map(({ x, y, side }, i): [number, number] => [
      left + (x + Math.sin(time * 0.6 + i * 2) * 9 + side * 60 * apart - side * 14 * lit[2]) * unit,
      top + (y + Math.cos(time * 0.5 + i) * 9 + (i ? 40 : -20) * apart) * unit,
    ]);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const loop = ([cx, cy]: [number, number], half: number, corner: number) => {
      ctx.beginPath();
      ctx.roundRect(cx - half, cy - half, 2 * half, 2 * half, corner);
    };
    const ring = (i: number) => {
      const { from, to, turn } = RINGS[i];
      const center = centers[i];
      const half = HALF * unit;
      const band = () => loop(center, half, CORNER * unit);
      const drawn = 1 - (1 - Math.min(1, Math.max(0, (time - i * 0.25) / DRAW))) ** 4;
      if (drawn <= 0) return;
      ctx.lineCap = "butt";
      ctx.lineWidth = BAND * unit;
      ctx.setLineDash(drawn < 1 ? [LENGTH * unit * drawn, LENGTH * unit * 2] : []);
      ctx.strokeStyle = GROUND;
      band();
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.11)";
      ctx.stroke();
      const paint = ctx.createLinearGradient(center[0] - half, center[1] - half, center[0] + half, center[1] + half);
      paint.addColorStop(0, from);
      paint.addColorStop(1, to);
      ctx.globalAlpha = Math.max(0, (lit[i] - 0.3) / 0.7);
      ctx.strokeStyle = paint;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (drawn >= 1) {
        for (let k = 1; k < 9; k += 1) {
          ctx.strokeStyle = `rgba(255,255,255,${0.012 + 0.04 * lit[i]})`;
          ctx.setLineDash([LENGTH * unit * 0.02 * k, LENGTH * unit * (1 - 0.02 * k)]);
          ctx.lineDashOffset = -time * (90 + 90 * lit[i]) * unit * turn + LENGTH * unit * 0.01 * k;
          ctx.stroke();
        }
        // 띠 안쪽 가장자리의 가는 빛
        ctx.lineWidth = 3 * unit;
        ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.5 * lit[i]})`;
        loop(center, half - (BAND / 2 - 1.5) * unit, Math.max(0, CORNER - BAND / 2) * unit);
        ctx.setLineDash([LENGTH * unit * 0.07, LENGTH * unit * 0.9]);
        ctx.lineDashOffset = -time * 210 * unit * turn;
        ctx.stroke();
        ctx.lineDashOffset = 0;
      }
      ctx.setLineDash([]);
    };

    ring(0);
    ring(1);
    // 한 자리에서는 첫 고리가 위로 지나가 서로 엮인다
    ctx.save();
    ctx.beginPath();
    ctx.rect(centers[1][0] - (HALF + 62) * unit, centers[0][1] + (HALF - 72) * unit, 130 * unit, 146 * unit);
    ctx.clip();
    ring(0);
    ctx.restore();
    if (lit[2] > 0.02) stars(ctx, [(centers[0][0] + centers[1][0]) / 2, (centers[0][1] + centers[1][1]) / 2], unit);
  };

  const star = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    for (let i = 1; i <= 4; i += 1) ctx.quadraticCurveTo(0, 0, Math.cos((i * Math.PI) / 2) * size, Math.sin((i * Math.PI) / 2) * size);
    ctx.fill();
    ctx.restore();
  };
  const stars = (ctx: CanvasRenderingContext2D, [x, y]: [number, number], unit: number) => {
    const size = lit[2] * unit;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 190 * size + 1);
    glow.addColorStop(0, `rgba(255,255,255,${0.34 * lit[2]})`);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 200 * size, y - 200 * size, 400 * size, 400 * size);
    ctx.fillStyle = "#fff";
    star(ctx, x, y, (86 + Math.sin(time * 2.4) * 8) * size, spin * 0.12);
    ctx.globalAlpha = lit[2];
    star(ctx, x + Math.cos(spin) * 118 * unit, y + Math.sin(spin) * 74 * unit, 24 * size, 0);
    star(ctx, x + Math.cos(spin + 2.6) * 96 * unit, y + Math.sin(spin + 2.6) * 104 * unit, 16 * size, 0);
    ctx.globalAlpha = 1;
  };

  return {
    draw,
    light: (key: string) => {
      want = LIT[key] ?? LIT.alt;
    },
  };
};
