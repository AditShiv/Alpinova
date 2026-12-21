import type { jsPDF as JsPdfType } from 'jspdf';
import { StudyCourse } from '../types/study';

interface ThemeConfig {
  id: 'science' | 'math' | 'tech' | 'literature' | 'history' | 'geography' | 'commerce' | 'general';
  label: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  bgTint: string;
  watermarkColor: string;
  contextIntro: string;
  studyTip: string;
}

const PAGE_W = 1400;
const PAGE_H = 1980; // Exact A4 ratio (1400 * 297 / 210 = 1980)
const MARGIN_X = 84;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const HEADER_SAFE_Y = 96;
const FOOTER_SAFE_Y = PAGE_H - 86;

const FONT_SANS = '"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif';
const FONT_DISPLAY = '"Outfit", "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", "Consolas", monospace';

function detectChapterTheme(course: StudyCourse): ThemeConfig {
  const haystack = `${course.subject} ${course.title} ${course.summary?.overview || ''}`.toLowerCase();

  if (/\b(physics|chemistry|biology|science|atom|cell|molecule|organic|genetics|thermodynamics|optics|electricity)\b/.test(haystack)) {
    return {
      id: 'science',
      label: 'Scientific Discovery Edition',
      primary: '#047857',
      primaryDark: '#064e3b',
      primarySoft: '#ecfdf5',
      accent: '#0284c7',
      accentSoft: '#f0f9ff',
      bgTint: '#f8fcfa',
      watermarkColor: 'rgba(4, 120, 87, 0.055)',
      contextIntro:
        `In ${course.subject || 'Science'}, understanding the underlying cause-and-effect mechanisms is far more valuable than memorizing isolated facts. This chapter connects core principles from "${course.title}" to observable phenomena and exam-ready reasoning.`,
      studyTip:
        'Draw quick mechanism diagrams or state changes in the margins as you read each section, then test yourself using the Active Recall questions before checking the Practice Quiz key.',
    };
  }

  if (/\b(math|mathematics|algebra|calculus|geometry|trigonometry|equation|matrix|probability|statistics|theorem|integral)\b/.test(haystack)) {
    return {
      id: 'math',
      label: 'Quantitative Mastery Edition',
      primary: '#4338ca',
      primaryDark: '#312e81',
      primarySoft: '#eef2ff',
      accent: '#0ea5e9',
      accentSoft: '#f0f9ff',
      bgTint: '#f9faff',
      watermarkColor: 'rgba(67, 56, 202, 0.05)',
      contextIntro:
        `Success in "${course.title}" comes from recognizing patterns and knowing when each rule or formula applies. Use the worked examples and intuition notes below to turn abstract steps into reliable problem-solving habits.`,
      studyTip:
        'Cover the worked examples and try solving the step on scrap paper first. Pay special attention to the Common Pitfalls section to avoid sign and boundary mistakes.',
    };
  }

  if (/\b(computer|coding|programming|algorithm|software|ai|artificial intelligence|python|java|data|network|database|cyber)\b/.test(haystack)) {
    return {
      id: 'tech',
      label: 'Systems & Computing Edition',
      primary: '#0e7490',
      primaryDark: '#164e63',
      primarySoft: '#ecfeff',
      accent: '#2563eb',
      accentSoft: '#eff6ff',
      bgTint: '#f8fcfd',
      watermarkColor: 'rgba(14, 116, 144, 0.055)',
      contextIntro:
        `"${course.title}" explores how structured logic, architecture, and real-world constraints work together in ${course.subject || 'computing'}. Mastering these building blocks helps you trace systems end-to-end and evaluate trade-offs clearly.`,
      studyTip:
        'Trace every concept with a concrete input-to-output example. When reviewing the pitfalls, ask yourself what edge case would break a naive approach.',
    };
  }

  if (/\b(hindi|english|literature|sahitya|sparsh|grammar|poetry|poem|prose|novel|story|essay|language|writing|kshitij)\b/.test(haystack)) {
    return {
      id: 'literature',
      label: 'Literary & Language Companion',
      primary: '#b45309',
      primaryDark: '#78350f',
      primarySoft: '#fffbeb',
      accent: '#be123c',
      accentSoft: '#fff1f2',
      bgTint: '#fffcf7',
      watermarkColor: 'rgba(180, 83, 9, 0.055)',
      contextIntro:
        `"${course.title}" brings together central themes, character perspectives, and expressive craft in ${course.subject || 'Literature'}. Reading with attention to context and tone makes both short-answer and analytical responses much stronger.`,
      studyTip:
        'Note key motifs, author intent, and supporting phrases alongside each section summary so you can cite clear evidence in your answers.',
    };
  }

  if (/\b(history|civics|polity|political|constitution|revolution|empire|war|democracy|freedom|heritage|social)\b/.test(haystack)) {
    return {
      id: 'history',
      label: 'Chronicle & Civics Workbook',
      primary: '#9a3412',
      primaryDark: '#7c2d12',
      primarySoft: '#fff7ed',
      accent: '#b45309',
      accentSoft: '#fefce8',
      bgTint: '#fdfaf7',
      watermarkColor: 'rgba(154, 52, 18, 0.055)',
      contextIntro:
        `Every event or institution in "${course.title}" grew out of earlier pressures, ideas, and turning points. Connect timelines with causes and consequences to see the full narrative clearly.`,
      studyTip:
        'Group each section around "Why it happened", "What changed", and "Long-term impact" while checking off your Mastery Checklist.',
    };
  }

  if (/\b(geography|earth|climate|environment|ecology|river|mountain|soil|agriculture|resource|map|monsoon)\b/.test(haystack)) {
    return {
      id: 'geography',
      label: 'Earth & Spatial Studies',
      primary: '#15803d',
      primaryDark: '#14532d',
      primarySoft: '#f0fdf4',
      accent: '#0284c7',
      accentSoft: '#f0f9ff',
      bgTint: '#f8fcf9',
      watermarkColor: 'rgba(21, 128, 61, 0.055)',
      contextIntro:
        `"${course.title}" examines how natural systems, landforms, and human communities interact across space and time. Visualizing spatial patterns makes definitions and case studies stick effortlessly.`,
      studyTip:
        'Picture real regions or maps as you read each concept, and link physical factors (climate, terrain) to human outcomes.',
    };
  }

  if (/\b(economics|commerce|business|finance|accounting|market|trade|gdp|inflation|banking|management)\b/.test(haystack)) {
    return {
      id: 'commerce',
      label: 'Economics & Strategy Guide',
      primary: '#0f766e',
      primaryDark: '#134e4a',
      primarySoft: '#f0fdfa',
      accent: '#d97706',
      accentSoft: '#fffbeb',
      bgTint: '#f8fbfb',
      watermarkColor: 'rgba(15, 118, 110, 0.055)',
      contextIntro:
        `"${course.title}" breaks down how decisions, incentives, and resources shape outcomes in ${course.subject || 'Economics & Commerce'}. Linking concepts to everyday headlines makes tricky distinctions crystal clear.`,
      studyTip:
        'Test every rule by asking what happens when demand, cost, or policy shifts—and compare your reasoning with the model answers.',
    };
  }

  return {
    id: 'general',
    label: 'Alpinova™ Study Packet',
    primary: '#059669',
    primaryDark: '#064e3b',
    primarySoft: '#ecfdf5',
    accent: '#0284c7',
    accentSoft: '#f0f9ff',
    bgTint: '#f9fbfa',
    watermarkColor: 'rgba(5, 150, 105, 0.055)',
    contextIntro:
      `Welcome to your complete study packet for "${course.title}" (${course.subject || 'General Studies'}). Everything from big-picture summaries to concept breakdowns, self-testing prompts, and practice questions is organized here for focused revision.`,
    studyTip:
      'Start with the Chapter Overview to build a mental map, tick off objectives in the Study Guide as you master them, and finish with the Practice Quiz without peeking at the answer key.',
  };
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

function drawChapterPageBackground(
  ctx: CanvasRenderingContext2D,
  theme: ThemeConfig,
  course: StudyCourse,
  pageNumber: number
) {
  // Base clean paper tint
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Soft tinted side/top atmospheric wash
  const grad = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  grad.addColorStop(0, theme.bgTint);
  grad.addColorStop(0.55, '#ffffff');
  grad.addColorStop(1, theme.bgTint);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle decorative corner ribbons / border frame
  ctx.strokeStyle = theme.watermarkColor;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 36, 36, PAGE_W - 72, PAGE_H - 72, 24);
  ctx.stroke();

  // Subject-themed subtle vector background art (non-intrusive, crisp print friendly)
  ctx.save();
  ctx.strokeStyle = theme.watermarkColor;
  ctx.fillStyle = theme.watermarkColor;
  ctx.lineWidth = 3;

  if (theme.id === 'science') {
    // Subtle orbital atom rings in bottom-right & top-right
    const cx = PAGE_W - 170;
    const cy = PAGE_H - 220;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 120, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();

    // Hexagonal molecular ring near top-left edge
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const hx = 140 + Math.cos(a) * 55;
      const hy = 380 + Math.sin(a) * 55;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (theme.id === 'math') {
    // Subtle coordinate grid corner + geometric triangle & circle
    const gx = PAGE_W - 280;
    const gy = PAGE_H - 310;
    for (let i = 0; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + i * 44, gy);
      ctx.lineTo(gx + i * 44, gy + 220);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, gy + i * 44);
      ctx.lineTo(gx + 220, gy + i * 44);
      ctx.stroke();
    }
    // Right triangle & arc
    ctx.beginPath();
    ctx.moveTo(90, PAGE_H - 180);
    ctx.lineTo(250, PAGE_H - 180);
    ctx.lineTo(90, PAGE_H - 320);
    ctx.closePath();
    ctx.stroke();
  } else if (theme.id === 'tech') {
    // Subtle circuit trace nodes
    const nodes = [
      [PAGE_W - 220, PAGE_H - 150],
      [PAGE_W - 140, PAGE_H - 210],
      [PAGE_W - 80, PAGE_H - 210],
      [PAGE_W - 140, PAGE_H - 290],
    ];
    ctx.beginPath();
    ctx.moveTo(nodes[0][0], nodes[0][1]);
    ctx.lineTo(nodes[1][0], nodes[1][1]);
    ctx.lineTo(nodes[2][0], nodes[2][1]);
    ctx.moveTo(nodes[1][0], nodes[1][1]);
    ctx.lineTo(nodes[3][0], nodes[3][1]);
    ctx.stroke();
    nodes.forEach(([nx, ny]) => {
      ctx.beginPath();
      ctx.arc(nx, ny, 7, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (theme.id === 'literature') {
    // Open book outline in corner
    const bx = PAGE_W - 220;
    const by = PAGE_H - 200;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - 55, by - 25, bx - 110, by);
    ctx.lineTo(bx - 110, by + 75);
    ctx.quadraticCurveTo(bx - 55, by + 50, bx, by + 75);
    ctx.quadraticCurveTo(bx + 55, by + 50, bx + 110, by + 75);
    ctx.lineTo(bx + 110, by);
    ctx.quadraticCurveTo(bx + 55, by - 25, bx, by);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx, by + 75);
    ctx.stroke();
  } else if (theme.id === 'history') {
    // Classical arch & pillars silhouette
    const px = PAGE_W - 220;
    const py = PAGE_H - 140;
    ctx.beginPath();
    ctx.arc(px, py - 85, 65, Math.PI, 0);
    ctx.stroke();
    [-55, -20, 20, 55].forEach((dx) => {
      ctx.beginPath();
      ctx.moveTo(px + dx, py - 85);
      ctx.lineTo(px + dx, py);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(px - 80, py);
    ctx.lineTo(px + 80, py);
    ctx.stroke();
  } else if (theme.id === 'geography' || theme.id === 'general') {
    // Alpinova mountain peaks & topographic contours
    const mx = PAGE_W - 340;
    const my = PAGE_H - 120;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + 85, my - 110);
    ctx.lineTo(mx + 145, my - 55);
    ctx.lineTo(mx + 215, my - 145);
    ctx.lineTo(mx + 295, my);
    ctx.stroke();
    // Subtle sun / compass circle
    ctx.beginPath();
    ctx.arc(mx + 145, my - 155, 24, 0, Math.PI * 2);
    ctx.stroke();
  } else if (theme.id === 'commerce') {
    // Rising trend bars + curve
    const cx = PAGE_W - 280;
    const cy = PAGE_H - 125;
    [35, 62, 92, 125].forEach((h, idx) => {
      ctx.strokeRect(cx + idx * 45, cy - h, 28, h);
    });
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 45);
    ctx.lineTo(cx + 50, cy - 85);
    ctx.lineTo(cx + 110, cy - 110);
    ctx.lineTo(cx + 185, cy - 155);
    ctx.stroke();
  }
  ctx.restore();

  // Running Header on page 2+
  if (pageNumber > 1) {
    ctx.fillStyle = '#64748b';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.textBaseline = 'alphabetic';
    const headerTitle = `${course.subject || 'Study Notes'} · ${course.title}`.slice(0, 78);
    ctx.fillText(headerTitle, MARGIN_X, 68);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, 82);
    ctx.lineTo(PAGE_W - MARGIN_X, 82);
    ctx.stroke();
  }
}

function drawPageFooter(
  ctx: CanvasRenderingContext2D,
  theme: ThemeConfig,
  course: StudyCourse,
  pageNumber: number,
  totalPages: number
) {
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, PAGE_H - 74);
  ctx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 74);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = `600 19px ${FONT_SANS}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Alpinova™ Study Notes · Powered by Qustrium™ · ${theme.label}`, MARGIN_X, PAGE_H - 46);

  const pageLabel = `Page ${pageNumber} of ${totalPages}`;
  const labelW = ctx.measureText(pageLabel).width;
  ctx.fillStyle = theme.primaryDark;
  ctx.font = `700 19px ${FONT_SANS}`;
  ctx.fillText(pageLabel, PAGE_W - MARGIN_X - labelW, PAGE_H - 46);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 14px ${FONT_SANS}`;
  ctx.fillText(
    'For educational revision only. NCERT & respective textbook titles belong to their respective copyright owners. Not affiliated with NCERT.',
    MARGIN_X,
    PAGE_H - 22
  );
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  const clean = (text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  ctx.font = font;
  const result: string[] = [];
  const paragraphs = clean.split('\n');

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) {
      result.push('');
      continue;
    }

    const words = trimmedPara.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) {
          result.push(currentLine);
          currentLine = '';
        }
        // If single word is wider than maxWidth, break cleanly by glyphs
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          const chars = Array.from(word);
          for (const ch of chars) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

class PdfCanvasComposer {
  private pages: HTMLCanvasElement[] = [];
  private ctx!: CanvasRenderingContext2D;
  private y = HEADER_SAFE_Y;
  private theme: ThemeConfig;
  private course: StudyCourse;

  constructor(course: StudyCourse) {
    this.course = course;
    this.theme = detectChapterTheme(course);
    this.startNewPage();
  }

  getTheme(): ThemeConfig {
    return this.theme;
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  private startNewPage() {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize canvas context for PDF generation.');
    }
    this.pages.push(canvas);
    this.ctx = context;
    drawChapterPageBackground(this.ctx, this.theme, this.course, this.pages.length);
    this.y = this.pages.length === 1 ? 64 : HEADER_SAFE_Y + 24;
  }

  ensureSpace(neededHeight: number) {
    if (this.y + neededHeight > FOOTER_SAFE_Y) {
      this.startNewPage();
    }
  }

  drawHeroHeader() {
    const boxX = MARGIN_X;
    const boxY = this.y;
    const boxW = CONTENT_W;
    const padding = 40;

    const titleFont = `800 44px ${FONT_DISPLAY}`;
    const titleLines = wrapTextLines(this.ctx, this.course.title || 'Untitled Chapter', boxW - padding * 2, titleFont);
    const titleH = Math.max(1, titleLines.length) * 54;

    const metaFont = `600 22px ${FONT_SANS}`;
    const metaText = `${this.course.subject || 'General Studies'}  ·  ${this.course.difficulty || 'Intermediate'}  ·  ${this.course.estimatedMinutes || 15} min study`;

    const totalH = padding + 38 + 14 + titleH + 22 + 34 + padding;

    // Gradient Banner Card
    const grad = this.ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + totalH);
    grad.addColorStop(0, this.theme.primaryDark);
    grad.addColorStop(1, this.theme.primary);
    this.ctx.fillStyle = grad;
    drawRoundedRect(this.ctx, boxX, boxY, boxW, totalH, 24);
    this.ctx.fill();

    // Subtle geometric accent inside banner
    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.arc(boxX + boxW - 90, boxY + 60, 110, 0, Math.PI * 2);
    this.ctx.stroke();
    this.ctx.beginPath();
    this.ctx.arc(boxX + boxW - 90, boxY + 60, 68, 0, Math.PI * 2);
    this.ctx.stroke();
    this.ctx.restore();

    let curY = boxY + padding;

    // Kicker label
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    this.ctx.font = `700 20px ${FONT_SANS}`;
    this.ctx.fillText(`${this.theme.label.toUpperCase()}  ·  COMPLETE STUDY NOTES`, boxX + padding, curY + 20);
    curY += 48;

    // Chapter Title
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = titleFont;
    for (const line of titleLines) {
      this.ctx.fillText(line, boxX + padding, curY + 34);
      curY += 54;
    }
    curY += 16;

    // Metadata line
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    this.ctx.font = metaFont;
    this.ctx.fillText(metaText, boxX + padding, curY + 20);

    this.y = boxY + totalH + 28;
  }

  drawChapterBackgroundCard() {
    const pad = 32;
    const innerW = CONTENT_W - pad * 2;
    const bodyFont = `400 24px ${FONT_SANS}`;
    const tipFont = `500 22px ${FONT_SANS}`;

    const introLines = wrapTextLines(this.ctx, this.theme.contextIntro, innerW, bodyFont);
    const tipLines = wrapTextLines(this.ctx, `Study Tip: ${this.theme.studyTip}`, innerW - 24, tipFont);

    const statsText = `Included in this packet:  ${this.course.summary?.sectionSummaries?.length || 0} Summary Sections  ·  ${this.course.keyConcepts?.length || 0} Key Concepts  ·  ${this.course.studyGuide?.objectives?.length || 0} Checklist Goals  ·  ${this.course.studyGuide?.activeRecallPrompts?.length || 0} Recall Tests  ·  ${this.course.practiceQuiz?.length || 0} Quiz Questions`;
    const statsLines = wrapTextLines(this.ctx, statsText, innerW, `600 21px ${FONT_SANS}`);

    const cardH =
      pad +
      36 +
      14 +
      introLines.length * 34 +
      18 +
      (tipLines.length * 31 + 28) +
      18 +
      statsLines.length * 30 +
      pad;

    this.ensureSpace(cardH + 24);

    // Card container
    this.ctx.fillStyle = this.theme.primarySoft;
    this.ctx.strokeStyle = '#cbd5e1';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 20);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = this.theme.primaryDark;
    this.ctx.font = `700 26px ${FONT_DISPLAY}`;
    this.ctx.fillText('Chapter Background & Study Roadmap', MARGIN_X + pad, curY + 24);
    curY += 50;

    this.ctx.fillStyle = '#1e293b';
    this.ctx.font = bodyFont;
    for (const line of introLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 22);
      curY += 34;
    }
    curY += 16;

    // Tip box inside background card
    const tipBoxH = tipLines.length * 31 + 26;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.strokeStyle = '#e2e8f0';
    drawRoundedRect(this.ctx, MARGIN_X + pad, curY, innerW, tipBoxH, 12);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#334155';
    this.ctx.font = tipFont;
    let tipY = curY + 14;
    for (const line of tipLines) {
      this.ctx.fillText(line, MARGIN_X + pad + 14, tipY + 20);
      tipY += 31;
    }
    curY += tipBoxH + 20;

    this.ctx.fillStyle = this.theme.primaryDark;
    this.ctx.font = `600 21px ${FONT_SANS}`;
    for (const line of statsLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 18);
      curY += 30;
    }

    this.y += cardH + 34;
  }

  drawSectionHeader(partLabel: string, title: string, subtitle?: string) {
    const needed = subtitle ? 112 : 84;
    this.ensureSpace(needed + 100); // Ensure header stays with following block

    this.ctx.fillStyle = this.theme.primary;
    this.ctx.font = `700 20px ${FONT_SANS}`;
    this.ctx.fillText(partLabel.toUpperCase(), MARGIN_X, this.y + 20);
    this.y += 30;

    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = `800 34px ${FONT_DISPLAY}`;
    this.ctx.fillText(title, MARGIN_X, this.y + 30);
    this.y += 44;

    if (subtitle) {
      this.ctx.fillStyle = '#475569';
      this.ctx.font = `400 22px ${FONT_SANS}`;
      this.ctx.fillText(subtitle, MARGIN_X, this.y + 18);
      this.y += 32;
    }

    this.ctx.strokeStyle = this.theme.primary;
    this.ctx.lineWidth = 3;
    this.ctx.beginPath();
    this.ctx.moveTo(MARGIN_X, this.y + 4);
    this.ctx.lineTo(MARGIN_X + 110, this.y + 4);
    this.ctx.stroke();

    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.moveTo(MARGIN_X + 118, this.y + 4);
    this.ctx.lineTo(PAGE_W - MARGIN_X, this.y + 4);
    this.ctx.stroke();

    this.y += 28;
  }

  drawParagraphsBlock(heading: string | null, text: string) {
    const pad = 28;
    const innerW = CONTENT_W - pad * 2;
    const bodyFont = `400 24px ${FONT_SANS}`;
    const lines = wrapTextLines(this.ctx, text, innerW, bodyFont);
    if (lines.length === 0 && !heading) return;

    // If fits on one page nicely, draw as single card; otherwise chunk by lines
    const headingH = heading ? 42 : 0;
    const totalH = pad * 2 + headingH + lines.length * 35;

    if (totalH <= FOOTER_SAFE_Y - HEADER_SAFE_Y - 40) {
      this.ensureSpace(totalH + 20);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.strokeStyle = '#e2e8f0';
      this.ctx.lineWidth = 1.5;
      drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, totalH, 18);
      this.ctx.fill();
      this.ctx.stroke();

      let curY = this.y + pad;
      if (heading) {
        this.ctx.fillStyle = this.theme.primaryDark;
        this.ctx.font = `700 25px ${FONT_DISPLAY}`;
        this.ctx.fillText(heading, MARGIN_X + pad, curY + 22);
        curY += headingH;
      }

      this.ctx.fillStyle = '#334155';
      this.ctx.font = bodyFont;
      for (const line of lines) {
        if (line) this.ctx.fillText(line, MARGIN_X + pad, curY + 24);
        curY += 35;
      }
      this.y += totalH + 24;
    } else {
      // Long overview: paginate line by line inside clean white cards
      let idx = 0;
      let isFirstChunk = true;
      while (idx < lines.length) {
        const availH = FOOTER_SAFE_Y - this.y - pad * 2 - (isFirstChunk && heading ? 42 : 0);
        const maxLines = Math.max(4, Math.floor(availH / 35));
        const chunk = lines.slice(idx, idx + maxLines);
        const chunkH = pad * 2 + (isFirstChunk && heading ? 42 : 0) + chunk.length * 35;

        this.ctx.fillStyle = '#ffffff';
        this.ctx.strokeStyle = '#e2e8f0';
        this.ctx.lineWidth = 1.5;
        drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, chunkH, 18);
        this.ctx.fill();
        this.ctx.stroke();

        let curY = this.y + pad;
        if (isFirstChunk && heading) {
          this.ctx.fillStyle = this.theme.primaryDark;
          this.ctx.font = `700 25px ${FONT_DISPLAY}`;
          this.ctx.fillText(heading, MARGIN_X + pad, curY + 22);
          curY += 42;
        }
        this.ctx.fillStyle = '#334155';
        this.ctx.font = bodyFont;
        for (const line of chunk) {
          if (line) this.ctx.fillText(line, MARGIN_X + pad, curY + 24);
          curY += 35;
        }
        idx += chunk.length;
        isFirstChunk = false;
        this.y += chunkH + 20;
        if (idx < lines.length) {
          this.startNewPage();
        }
      }
    }
  }

  drawSectionSummaryCard(index: number, heading: string, summary: string, takeaway: string) {
    const pad = 28;
    const innerW = CONTENT_W - pad * 2;
    const titleFont = `700 26px ${FONT_DISPLAY}`;
    const bodyFont = `400 23px ${FONT_SANS}`;
    const takeFont = `500 22px ${FONT_SANS}`;

    const headLines = wrapTextLines(this.ctx, heading, innerW, titleFont);
    const bodyLines = wrapTextLines(this.ctx, summary, innerW, bodyFont);
    const takeLines = wrapTextLines(this.ctx, `Core Takeaway: ${takeaway}`, innerW - 24, takeFont);

    const takeBoxH = takeLines.length > 0 ? takeLines.length * 30 + 24 : 0;
    const cardH =
      pad +
      30 +
      headLines.length * 34 +
      10 +
      bodyLines.length * 33 +
      (takeBoxH > 0 ? 18 + takeBoxH : 0) +
      pad;

    this.ensureSpace(cardH + 20);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 18);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = '#64748b';
    this.ctx.font = `700 19px ${FONT_MONO}`;
    this.ctx.fillText(`SECTION ${String(index + 1).padStart(2, '0')}`, MARGIN_X + pad, curY + 18);
    curY += 30;

    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = titleFont;
    for (const line of headLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 24);
      curY += 34;
    }
    curY += 10;

    this.ctx.fillStyle = '#334155';
    this.ctx.font = bodyFont;
    for (const line of bodyLines) {
      if (line) this.ctx.fillText(line, MARGIN_X + pad, curY + 22);
      curY += 33;
    }

    if (takeBoxH > 0) {
      curY += 16;
      this.ctx.fillStyle = this.theme.primarySoft;
      this.ctx.strokeStyle = '#d1fae5';
      drawRoundedRect(this.ctx, MARGIN_X + pad, curY, innerW, takeBoxH, 12);
      this.ctx.fill();
      this.ctx.stroke();

      this.ctx.fillStyle = this.theme.primaryDark;
      this.ctx.font = takeFont;
      let ty = curY + 12;
      for (const line of takeLines) {
        this.ctx.fillText(line, MARGIN_X + pad + 14, ty + 20);
        ty += 30;
      }
    }

    this.y += cardH + 20;
  }

  drawConceptCard(
    index: number,
    concept: StudyCourse['keyConcepts'][number]
  ) {
    const pad = 28;
    const innerW = CONTENT_W - pad * 2;
    const titleFont = `700 27px ${FONT_DISPLAY}`;
    const bodyFont = `400 23px ${FONT_SANS}`;
    const formulaFont = `600 21px ${FONT_MONO}`;
    const metaFont = `400 22px ${FONT_SANS}`;

    const headLines = wrapTextLines(this.ctx, concept.title, innerW, titleFont);
    const expLines = wrapTextLines(this.ctx, concept.explanation, innerW, bodyFont);
    const formulaLines = concept.formulaOrRule
      ? wrapTextLines(this.ctx, concept.formulaOrRule, innerW - 28, formulaFont)
      : [];
    const intuitionLines = concept.intuition
      ? wrapTextLines(this.ctx, `Intuition: ${concept.intuition}`, innerW, metaFont)
      : [];
    const exampleLines = concept.example
      ? wrapTextLines(this.ctx, `Example: ${concept.example}`, innerW, metaFont)
      : [];

    const formulaBoxH = formulaLines.length > 0 ? 32 + formulaLines.length * 30 + 18 : 0;

    const cardH =
      pad +
      28 +
      headLines.length * 35 +
      10 +
      expLines.length * 33 +
      (formulaBoxH > 0 ? 16 + formulaBoxH : 0) +
      (intuitionLines.length > 0 ? 18 + intuitionLines.length * 31 : 0) +
      (exampleLines.length > 0 ? 12 + exampleLines.length * 31 : 0) +
      pad;

    this.ensureSpace(cardH + 20);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 18);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = this.theme.primary;
    this.ctx.font = `700 19px ${FONT_MONO}`;
    this.ctx.fillText(`CONCEPT ${String(index + 1).padStart(2, '0')}`, MARGIN_X + pad, curY + 18);
    curY += 28;

    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = titleFont;
    for (const line of headLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 25);
      curY += 35;
    }
    curY += 10;

    this.ctx.fillStyle = '#334155';
    this.ctx.font = bodyFont;
    for (const line of expLines) {
      if (line) this.ctx.fillText(line, MARGIN_X + pad, curY + 22);
      curY += 33;
    }

    if (formulaBoxH > 0) {
      curY += 16;
      this.ctx.fillStyle = '#f8fafc';
      this.ctx.strokeStyle = '#cbd5e1';
      drawRoundedRect(this.ctx, MARGIN_X + pad, curY, innerW, formulaBoxH, 12);
      this.ctx.fill();
      this.ctx.stroke();

      this.ctx.fillStyle = '#64748b';
      this.ctx.font = `700 18px ${FONT_SANS}`;
      this.ctx.fillText('RULE / FORMULA', MARGIN_X + pad + 14, curY + 24);

      this.ctx.fillStyle = '#0f172a';
      this.ctx.font = formulaFont;
      let fy = curY + 34;
      for (const line of formulaLines) {
        this.ctx.fillText(line, MARGIN_X + pad + 14, fy + 20);
        fy += 30;
      }
      curY += formulaBoxH;
    }

    if (intuitionLines.length > 0) {
      curY += 18;
      this.ctx.fillStyle = '#1e293b';
      this.ctx.font = metaFont;
      for (const line of intuitionLines) {
        this.ctx.fillText(line, MARGIN_X + pad, curY + 21);
        curY += 31;
      }
    }

    if (exampleLines.length > 0) {
      curY += 12;
      this.ctx.fillStyle = '#475569';
      this.ctx.font = metaFont;
      for (const line of exampleLines) {
        this.ctx.fillText(line, MARGIN_X + pad, curY + 21);
        curY += 31;
      }
    }

    this.y += cardH + 20;
  }

  drawChecklistBox(objectives: string[]) {
    if (objectives.length === 0) return;

    const pad = 28;
    const innerW = CONTENT_W - pad * 2 - 42;
    const itemFont = `500 22px ${FONT_SANS}`;

    // Header for checklist
    this.ensureSpace(140);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = `700 26px ${FONT_DISPLAY}`;
    this.ctx.fillText('Chapter Mastery Checklist (Print & Check Off)', MARGIN_X, this.y + 24);
    this.y += 42;

    objectives.forEach((obj) => {
      const lines = wrapTextLines(this.ctx, obj, innerW, itemFont);
      const rowH = Math.max(46, lines.length * 31 + 22);
      this.ensureSpace(rowH + 10);

      this.ctx.fillStyle = '#ffffff';
      this.ctx.strokeStyle = '#e2e8f0';
      this.ctx.lineWidth = 1.5;
      drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, rowH, 12);
      this.ctx.fill();
      this.ctx.stroke();

      // Checkbox square
      this.ctx.strokeStyle = this.theme.primary;
      this.ctx.lineWidth = 2.2;
      drawRoundedRect(this.ctx, MARGIN_X + 20, this.y + 15, 22, 22, 5);
      this.ctx.stroke();

      this.ctx.fillStyle = '#1e293b';
      this.ctx.font = itemFont;
      let ly = this.y + 14;
      for (const line of lines) {
        this.ctx.fillText(line, MARGIN_X + 58, ly + 20);
        ly += 31;
      }
      this.y += rowH + 10;
    });

    this.y += 18;
  }

  drawActiveRecallItem(index: number, question: string, modelAnswer: string) {
    const pad = 26;
    const innerW = CONTENT_W - pad * 2;
    const qFont = `700 23px ${FONT_SANS}`;
    const aFont = `400 22px ${FONT_SANS}`;

    const qLines = wrapTextLines(this.ctx, `${index + 1}. ${question}`, innerW, qFont);
    const aLines = wrapTextLines(this.ctx, `Model Answer: ${modelAnswer}`, innerW - 24, aFont);

    const aBoxH = aLines.length * 31 + 24;
    const cardH = pad + qLines.length * 32 + 14 + aBoxH + pad;

    this.ensureSpace(cardH + 16);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 16);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = qFont;
    for (const line of qLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 22);
      curY += 32;
    }
    curY += 12;

    this.ctx.fillStyle = this.theme.accentSoft;
    this.ctx.strokeStyle = '#bae6fd';
    drawRoundedRect(this.ctx, MARGIN_X + pad, curY, innerW, aBoxH, 12);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#0c4a6e';
    this.ctx.font = aFont;
    let ay = curY + 12;
    for (const line of aLines) {
      this.ctx.fillText(line, MARGIN_X + pad + 14, ay + 20);
      ay += 31;
    }

    this.y += cardH + 16;
  }

  drawPitfallCard(index: number, misconception: string, correction: string) {
    const pad = 26;
    const innerW = CONTENT_W - pad * 2;
    const mFont = `600 22px ${FONT_SANS}`;
    const cFont = `400 22px ${FONT_SANS}`;

    const mLines = wrapTextLines(this.ctx, `Pitfall ${index + 1}: ${misconception}`, innerW, mFont);
    const cLines = wrapTextLines(this.ctx, `Correction: ${correction}`, innerW, cFont);
    const cardH = pad + mLines.length * 31 + 12 + cLines.length * 31 + pad;

    this.ensureSpace(cardH + 16);

    this.ctx.fillStyle = '#fff9f9';
    this.ctx.strokeStyle = '#fecdd3';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 16);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = '#be123c';
    this.ctx.font = mFont;
    for (const line of mLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 21);
      curY += 31;
    }
    curY += 12;

    this.ctx.fillStyle = '#065f46';
    this.ctx.font = cFont;
    for (const line of cLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 21);
      curY += 31;
    }

    this.y += cardH + 16;
  }

  drawQuizQuestionCard(
    index: number,
    q: StudyCourse['practiceQuiz'][number]
  ) {
    const pad = 26;
    const innerW = CONTENT_W - pad * 2;
    const qFont = `700 24px ${FONT_SANS}`;
    const optFont = `400 22px ${FONT_SANS}`;

    const qLines = wrapTextLines(this.ctx, `Q${index + 1}. ${q.question}`, innerW, qFont);

    const optLinesList = q.options.map((opt, oIdx) => {
      const letter = String.fromCharCode(65 + oIdx);
      return wrapTextLines(this.ctx, `${letter}) ${opt}`, innerW - 46, optFont);
    });

    const optsH = optLinesList.reduce((sum, lines) => sum + Math.max(1, lines.length) * 30 + 10, 0);
    const cardH = pad + 26 + qLines.length * 34 + 14 + optsH + pad;

    this.ensureSpace(cardH + 18);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 16);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = '#64748b';
    this.ctx.font = `700 18px ${FONT_MONO}`;
    this.ctx.fillText(`QUESTION ${index + 1} · ${(q.difficulty || 'medium').toUpperCase()}`, MARGIN_X + pad, curY + 16);
    curY += 28;

    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = qFont;
    for (const line of qLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 23);
      curY += 34;
    }
    curY += 14;

    optLinesList.forEach((lines) => {
      // Option bubble circle
      this.ctx.strokeStyle = '#94a3b8';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.arc(MARGIN_X + pad + 12, curY + 15, 10, 0, Math.PI * 2);
      this.ctx.stroke();

      this.ctx.fillStyle = '#1e293b';
      this.ctx.font = optFont;
      lines.forEach((line) => {
        this.ctx.fillText(line, MARGIN_X + pad + 36, curY + 22);
        curY += 30;
      });
      curY += 10;
    });

    this.y += cardH + 18;
  }

  drawAnswerKeyCard(
    index: number,
    q: StudyCourse['practiceQuiz'][number]
  ) {
    const pad = 22;
    const innerW = CONTENT_W - pad * 2;
    const ansFont = `700 22px ${FONT_SANS}`;
    const expFont = `400 21px ${FONT_SANS}`;

    const correctLetter = String.fromCharCode(65 + (q.correctIndex ?? 0));
    const correctOption = q.options?.[q.correctIndex] || '';
    const ansText = `Q${index + 1} Answer: ${correctLetter}) ${correctOption}`;
    const ansLines = wrapTextLines(this.ctx, ansText, innerW, ansFont);
    const expLines = q.explanation
      ? wrapTextLines(this.ctx, `Explanation: ${q.explanation}`, innerW, expFont)
      : [];

    const cardH = pad + ansLines.length * 30 + (expLines.length > 0 ? 8 + expLines.length * 29 : 0) + pad;
    this.ensureSpace(cardH + 14);

    this.ctx.fillStyle = this.theme.primarySoft;
    this.ctx.strokeStyle = '#bbf7d0';
    this.ctx.lineWidth = 1.5;
    drawRoundedRect(this.ctx, MARGIN_X, this.y, CONTENT_W, cardH, 14);
    this.ctx.fill();
    this.ctx.stroke();

    let curY = this.y + pad;

    this.ctx.fillStyle = this.theme.primaryDark;
    this.ctx.font = ansFont;
    for (const line of ansLines) {
      this.ctx.fillText(line, MARGIN_X + pad, curY + 20);
      curY += 30;
    }

    if (expLines.length > 0) {
      curY += 8;
      this.ctx.fillStyle = '#334155';
      this.ctx.font = expFont;
      for (const line of expLines) {
        this.ctx.fillText(line, MARGIN_X + pad, curY + 20);
        curY += 29;
      }
    }

    this.y += cardH + 14;
  }

  drawSubHeading(text: string) {
    this.ensureSpace(70);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = `700 26px ${FONT_DISPLAY}`;
    this.ctx.fillText(text, MARGIN_X, this.y + 24);
    this.y += 42;
  }

  addGap(px: number) {
    this.y += px;
  }

  startNewSectionPageIfCrowded(minRemaining = 320) {
    if (FOOTER_SAFE_Y - this.y < minRemaining) {
      this.startNewPage();
    }
  }

  async finalizeToPdf(): Promise<JsPdfType> {
    const { jsPDF } = await import('jspdf');
    const total = this.pages.length;
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    this.pages.forEach((canvas, idx) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawPageFooter(ctx, this.theme, this.course, idx + 1, total);
      }
      if (idx > 0) {
        pdf.addPage('a4', 'portrait');
      }
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    });

    return pdf;
  }
}

export async function exportChapterNotesPdf(course: StudyCourse): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts
    }
  }

  const composer = new PdfCanvasComposer(course);

  // Cover banner + Chapter background card
  composer.drawHeroHeader();
  composer.drawChapterBackgroundCard();

  // PART 1: SUMMARIES
  composer.drawSectionHeader(
    'Part 01',
    'Summaries',
    'Big-picture overview followed by section-by-section takeaways'
  );
  if (course.summary?.overview) {
    composer.drawParagraphsBlock('Chapter Overview', course.summary.overview);
  }
  const sections = course.summary?.sectionSummaries || [];
  sections.forEach((sec, idx) => {
    composer.drawSectionSummaryCard(idx, sec.heading, sec.summary, sec.takeaway);
  });
  composer.addGap(16);

  // PART 2: KEY CONCEPTS
  const concepts = course.keyConcepts || [];
  if (concepts.length > 0) {
    composer.startNewSectionPageIfCrowded(380);
    composer.drawSectionHeader(
      'Part 02',
      'Key Concepts',
      'Core definitions, rules, intuition, and worked examples'
    );
    concepts.forEach((concept, idx) => {
      composer.drawConceptCard(idx, concept);
    });
    composer.addGap(16);
  }

  // PART 3: STUDY GUIDE
  const objectives = course.studyGuide?.objectives || [];
  const recallPrompts = course.studyGuide?.activeRecallPrompts || [];
  const pitfalls = course.studyGuide?.commonPitfalls || [];
  if (objectives.length > 0 || recallPrompts.length > 0 || pitfalls.length > 0) {
    composer.startNewSectionPageIfCrowded(380);
    composer.drawSectionHeader(
      'Part 03',
      'Study Guide',
      'Mastery checklist, active recall prompts, and common pitfalls'
    );

    if (objectives.length > 0) {
      composer.drawChecklistBox(objectives);
    }

    if (recallPrompts.length > 0) {
      composer.drawSubHeading('Active Recall Self-Tests');
      recallPrompts.forEach((item, idx) => {
        composer.drawActiveRecallItem(idx, item.question, item.modelAnswer);
      });
      composer.addGap(14);
    }

    if (pitfalls.length > 0) {
      composer.drawSubHeading('Common Pitfalls & Misconceptions');
      pitfalls.forEach((pitfall, idx) => {
        composer.drawPitfallCard(idx, pitfall.misconception, pitfall.correction);
      });
      composer.addGap(14);
    }
  }

  // PART 4: PRACTICE QUIZ & ANSWER KEY
  const quiz = course.practiceQuiz || [];
  if (quiz.length > 0) {
    composer.startNewSectionPageIfCrowded(420);
    composer.drawSectionHeader(
      'Part 04',
      'Practice Quiz',
      'Solve all questions first, then verify your work using the Answer Key below'
    );

    quiz.forEach((q, idx) => {
      composer.drawQuizQuestionCard(idx, q);
    });

    composer.addGap(20);
    composer.startNewSectionPageIfCrowded(340);
    composer.drawSectionHeader(
      'Part 04 · Solutions',
      'Practice Quiz Answer Key',
      'Correct options and step-by-step explanations'
    );

    quiz.forEach((q, idx) => {
      composer.drawAnswerKeyCard(idx, q);
    });
  }

  const pdf = await composer.finalizeToPdf();
  const safeSlug = (course.title || 'chapter-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  pdf.save(`${safeSlug || 'chapter-notes'}-study-packet.pdf`);
}
