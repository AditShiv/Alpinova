export interface AchievementCardParams {
  personName: string;
  className: string;
  schoolName?: string;
  tries: number;
  topic: string;
  scorePercent: number;
  isPerfect: boolean;
  dateText?: string;
}

export function formatAchievementDate(msOrDate?: number | Date): string {
  const d = msOrDate instanceof Date ? msOrDate : new Date(msOrDate ?? Date.now());
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function buildAchievementShareUrl(achievementId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('summit', achievementId);
  return url.toString();
}

function formatTriesText(tries: number): string {
  const n = Math.max(1, Math.round(tries || 1));
  return `${n} ${n === 1 ? 'try' : 'tries'}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

interface StyledSegment {
  text: string;
  color: string;
  bold?: boolean;
}

function drawWrappedStyledParagraph(
  ctx: CanvasRenderingContext2D,
  segments: StyledSegment[],
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  fontSize: number
) {
  // Tokenize by spaces while preserving segment style
  const tokens: { text: string; color: string; bold: boolean }[] = [];
  segments.forEach((seg) => {
    const parts = seg.text.split(/(\s+)/);
    parts.forEach((p) => {
      if (p.length > 0) {
        tokens.push({ text: p, color: seg.color, bold: Boolean(seg.bold) });
      }
    });
  });

  const measureToken = (tok: { text: string; bold: boolean }) => {
    ctx.font = `${tok.bold ? 700 : 500} ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
    return ctx.measureText(tok.text).width;
  };

  type LineItem = { text: string; color: string; bold: boolean; width: number };
  const lines: LineItem[][] = [];
  let currentLine: LineItem[] = [];
  let currentWidth = 0;

  for (const tok of tokens) {
    const isSpace = /^\s+$/.test(tok.text);
    if (isSpace && currentLine.length === 0) continue;

    const w = measureToken(tok);
    if (!isSpace && currentLine.length > 0 && currentWidth + w > maxWidth) {
      // Trim trailing whitespace token
      while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
        currentLine.pop();
      }
      lines.push(currentLine);
      currentLine = [];
      currentWidth = 0;
    }

    currentLine.push({ ...tok, width: w });
    currentWidth += w;
  }

  if (currentLine.length > 0) {
    while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
      currentLine.pop();
    }
    if (currentLine.length > 0) lines.push(currentLine);
  }

  lines.forEach((line, lineIdx) => {
    const totalLineW = line.reduce((acc, item) => acc + item.width, 0);
    let cursorX = centerX - totalLineW / 2;
    const y = startY + lineIdx * lineHeight;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    for (const item of line) {
      ctx.font = `${item.bold ? 700 : 500} ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, cursorX, y);
      cursorX += item.width;
    }
  });
}

export function renderAchievementCardCanvas(
  params: AchievementCardParams
): HTMLCanvasElement {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const person = (params.personName || 'Climber').trim();
  const className = (params.className || 'Class').trim();
  const schoolName = (params.schoolName || '').trim();
  const topic = (params.topic || 'Chapter').trim();
  const triesText = formatTriesText(params.tries);
  const scorePct = Math.max(0, Math.min(100, Math.round(params.scorePercent || 0)));
  const dateText = (params.dateText || '').trim() || formatAchievementDate();

  // 1. Deep alpine night-to-dawn sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#020617');
  skyGrad.addColorStop(0.55, '#0F172A');
  skyGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Aurora glow & golden sunburst behind mountain peak
  const auroraGrad = ctx.createRadialGradient(600, 390, 20, 600, 390, 420);
  auroraGrad.addColorStop(0, 'rgba(251, 191, 36, 0.30)');
  auroraGrad.addColorStop(0.45, 'rgba(16, 185, 129, 0.16)');
  auroraGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = auroraGrad;
  ctx.fillRect(0, 0, width, height);

  // Twinkling stars
  const starCoords = [
    [110, 88, 2],
    [220, 140, 1.5],
    [340, 74, 2.2],
    [495, 112, 1.4],
    [760, 84, 2],
    [910, 128, 1.7],
    [1045, 76, 2.1],
    [1120, 165, 1.5],
    [160, 225, 1.4],
    [1010, 230, 1.6],
  ];
  starCoords.forEach(([sx, sy, sr], idx) => {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = idx % 3 === 0 ? 'rgba(253, 224, 71, 0.78)' : 'rgba(248, 250, 252, 0.65)';
    ctx.fill();
  });

  // 3. Distant mountain silhouettes at bottom
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, 520);
  ctx.lineTo(175, 420);
  ctx.lineTo(350, 505);
  ctx.lineTo(600, 355);
  ctx.lineTo(840, 500);
  ctx.lineTo(1035, 410);
  ctx.lineTo(width, 505);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Snow cap on central summit peak
  ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
  ctx.beginPath();
  ctx.moveTo(600, 355);
  ctx.lineTo(505, 430);
  ctx.lineTo(558, 418);
  ctx.lineTo(600, 442);
  ctx.lineTo(646, 416);
  ctx.lineTo(695, 430);
  ctx.closePath();
  ctx.fill();

  // Summit flag pole + emerald pennant at peak
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(600, 357);
  ctx.lineTo(600, 292);
  ctx.stroke();

  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.moveTo(603, 294);
  ctx.lineTo(662, 310);
  ctx.lineTo(603, 326);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(600, 290, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE047';
  ctx.fill();

  // 4. Frosted central showcase frame
  ctx.save();
  drawRoundedRect(ctx, 72, 64, width - 144, height - 128, 28);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
  ctx.stroke();
  ctx.restore();

  // Top gold accent rule inside card
  const barGrad = ctx.createLinearGradient(120, 0, width - 120, 0);
  barGrad.addColorStop(0, '#10B981');
  barGrad.addColorStop(0.5, '#FBBF24');
  barGrad.addColorStop(1, '#38BDF8');
  drawRoundedRect(ctx, 110, 92, width - 220, 5, 3);
  ctx.fillStyle = barGrad;
  ctx.fill();

  // Eyebrow badge text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#FCD34D';
  const eyebrow = params.isPerfect
    ? 'ALPINOVA™  ·  PERFECT SUMMIT CONQUERED'
    : 'ALPINOVA™  ·  SUMMIT CONQUERED';
  ctx.fillText(eyebrow, width / 2, 136);

  // Main celebratory sentence: "<person> of <class>, <school> reached the summit in <tries> in <topic>."
  const combinedLen = person.length + className.length + schoolName.length + topic.length;
  const headlineSize = combinedLen > 92 ? 28 : combinedLen > 62 ? 32 : 36;
  const lineHeight = combinedLen > 92 ? 40 : 46;
  const headlineSegments: StyledSegment[] = [
    { text: person, color: '#34D399', bold: true },
    { text: ' of ', color: '#E2E8F0', bold: false },
    { text: className, color: '#FFFFFF', bold: true },
  ];
  if (schoolName) {
    headlineSegments.push(
      { text: ', ', color: '#E2E8F0', bold: false },
      { text: schoolName, color: '#A7F3D0', bold: true }
    );
  }
  headlineSegments.push(
    { text: ' reached the summit in ', color: '#E2E8F0', bold: false },
    { text: triesText, color: '#FDE047', bold: true },
    { text: ' in ', color: '#E2E8F0', bold: false },
    { text: `${topic}.`, color: '#38BDF8', bold: true }
  );

  drawWrappedStyledParagraph(
    ctx,
    headlineSegments,
    width / 2,
    224,
    width - 240,
    lineHeight,
    headlineSize
  );

  // 5. Four crisp metric cards at bottom of frame
  const cardW = 224;
  const cardH = 104;
  const gap = 20;
  const startX = (width - (cardW * 4 + gap * 3)) / 2;
  const cardY = 434;

  const metrics = [
    {
      label: 'SCORE',
      value: params.isPerfect ? `${scorePct}% · Perfect` : `${scorePct}%`,
      accent: '#34D399',
    },
    {
      label: 'ATTEMPT',
      value: triesText,
      accent: '#FDE047',
    },
    {
      label: 'DATE',
      value: dateText,
      accent: '#F8FAFC',
    },
    {
      label: 'ELEVATION',
      value: '4,800m Peak',
      accent: '#38BDF8',
    },
  ];

  metrics.forEach((m, idx) => {
    const x = startX + idx * (cardW + gap);
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(m.label, x + cardW / 2, cardY + 34);

    ctx.font = '700 22px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = m.accent;
    ctx.fillText(m.value, x + cardW / 2, cardY + 70);
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.font = '600 15px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(
    schoolName
      ? `${schoolName}  ·  Alpinova™ Mastery Milestone`
      : 'Alpinova™ · Powered by Qustrium™ · Mastery Milestone',
    width / 2,
    height - 92
  );

  return canvas;
}

export function renderAchievementCardDataUrl(params: AchievementCardParams): string {
  const canvas = renderAchievementCardCanvas(params);
  return canvas.toDataURL('image/png');
}

export async function renderAchievementCardBlob(params: AchievementCardParams): Promise<Blob> {
  const canvas = renderAchievementCardCanvas(params);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate achievement card image.'));
    }, 'image/png');
  });
}

export async function downloadAchievementCardPng(params: AchievementCardParams): Promise<void> {
  const blob = await renderAchievementCardBlob(params);
  const url = URL.createObjectURL(blob);
  const slug = (params.topic || 'summit')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const link = document.createElement('a');
  link.href = url;
  link.download = `alpinova-${slug || 'achievement'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyAchievementCardImage(
  params: AchievementCardParams
): Promise<'copied' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return 'unsupported';
  }
  try {
    const blob = await renderAchievementCardBlob(params);
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob }),
    ]);
    return 'copied';
  } catch {
    return 'unsupported';
  }
}
