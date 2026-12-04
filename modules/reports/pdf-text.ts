import { jsPDF } from "jspdf";

export const reportColor = {
  ink: "#231815",
  muted: "#5D4B42",
  brown: "#4A2E27",
  paper: "#FCF9F5",
  cream: "#F0E8DF",
  border: "#DDCFC2",
  blue: "#D8E5F2",
  red: "#4D0E12",
  paleRed: "#F5E6E5",
};

export const reportFontFiles = {
  arabic: "NotoSansArabic.ttf",
  latin: "NotoSans-Regular.ttf",
} as const;

export type ReportFonts = Record<keyof typeof reportFontFiles, string>;

// Strip direction controls added by Intl (or present in a stored label). The
// PDF renderer takes logical text and reorders it into visual glyph order.
const clean = (text: string) => text.replace(/\p{Bidi_Control}/gu, "");

function shapeIsoDateLine(doc: jsPDF, line: string) {
  const marked = line.replace(/\b\d{4}-\d{2}-\d{2}\b/gu, "\u200e$&\u200e");
  if (marked === line) return null;
  const options = {
    isInputVisual: false,
    isInputRtl: true,
    isOutputVisual: true,
    isOutputRtl: false,
    isSymmetricSwapping: true,
  };
  // jsPDF ships this bidi pass in Node and browser builds but omits its type.
  // Reorder first, then remove the marks so the embedded font never paints them.
  const { __bidiEngine__: Bidi } = jsPDF as typeof jsPDF & {
    __bidiEngine__: new (settings: typeof options) => {
      doBidiReorder(value: string): string;
    };
  };
  return clean(new Bidi(options).doBidiReorder(doc.processArabic(marked)));
}

export function pdfText(doc: jsPDF, rtl: boolean) {
  return (
    value: string,
    x: number,
    y: number,
    {
      size = 11,
      color = reportColor.ink,
      width = 520,
      lines = 1,
      fitSingleLine = false,
      align = rtl ? "right" : "left",
    }: {
      size?: number;
      color?: string;
      width?: number;
      lines?: number;
      fitSingleLine?: boolean;
      align?: "left" | "right" | "center";
    } = {},
  ) => {
    const text = clean(value);
    const arabic = /\p{Script=Arabic}/u.test(text);
    doc.setFont(arabic ? "ReportArabic" : "ReportLatin");
    doc.setFontSize(size);
    doc.setTextColor(color);
    // A monetary value cannot lose a digit or its currency to an ellipsis.
    // Measure with the embedded font and shrink only when the exact value needs it.
    if (fitSingleLine) {
      const measured = doc.getTextWidth(text);
      if (measured > width) {
        size = Math.floor(((size * width) / measured) * 10) / 10;
        doc.setFontSize(size);
      }
    }
    const wrapped = fitSingleLine
      ? [text]
      : (doc.splitTextToSize(text, width) as string[]);
    if (wrapped.length > lines) {
      let last = Array.from(wrapped[lines - 1]);
      while (doc.getTextWidth(`${last.join("")}…`) > width && last.length)
        last = last.slice(0, -1);
      wrapped[lines - 1] = `${last.join("").trimEnd()}…`;
    }
    const visible = wrapped.slice(0, lines);
    visible.forEach((line, index) => {
      const visual = arabic ? shapeIsoDateLine(doc, line) : null;
      doc.text(visual ?? line, x, y + index * (size + 3), {
        align,
        isInputVisual: visual !== null,
        isInputRtl: arabic && visual === null,
        isOutputVisual: true,
        isOutputRtl: false,
        isSymmetricSwapping: arabic,
      });
    });
    return (visible.length - 1) * (size + 3);
  };
}

export function pdfPanel(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = reportColor.cream,
) {
  doc.setFillColor(fill).setDrawColor(reportColor.border).setLineWidth(0.8);
  doc.roundedRect(x, y, width, height, 7, 7, "FD");
}
