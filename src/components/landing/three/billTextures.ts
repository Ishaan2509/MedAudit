/**
 * Canvas-drawn textures for the 3D hero. Drawing the bill at runtime keeps the scene free of image
 * downloads (no GLTF, no texture files) and lets it use the page's own typeface. All data is fictional.
 */

export const BILL_PX = { w: 1024, h: 1434 } as const;

export type RowOutcome = "verified" | "confirmed" | "potential" | "insufficient";

export const BILL_ROWS: readonly { item: string; amount: string; outcome?: RowOutcome }[] = [
  { item: "Room rent · twin sharing × 3 days", amount: "13,500", outcome: "verified" },
  { item: "Consultant visits × 4", amount: "3,200" },
  { item: "CBC (complete blood count)", amount: "650" },
  { item: "CBC (complete blood count)", amount: "650", outcome: "confirmed" },
  { item: "Inj. Ceftriaxone 1 g × 10", amount: "4,800", outcome: "potential" },
  { item: "Surgical consumables kit", amount: "6,200", outcome: "insufficient" },
  { item: "Nursing charges × 3 days", amount: "4,500" },
];

/** Row geometry on the bill canvas, in pixels. Shared with the scene so highlights line up with the text. */
export const ROW_TOP = 420;
export const ROW_H = 92;
export const ROW_X0 = 72;
export const ROW_X1 = BILL_PX.w - 72;

export const OUTCOME_COLOURS: Record<RowOutcome, { solid: string; soft: string; label: string }> = {
  verified: { solid: "#2f8f6a", soft: "#e3f2ea", label: "Verified legitimate" },
  confirmed: { solid: "#b4532a", soft: "#fbe7dc", label: "Confirmed discrepancy" },
  potential: { solid: "#c98a1b", soft: "#fbf0d9", label: "Potential discrepancy" },
  insufficient: { solid: "#7f8c87", soft: "#ecefed", label: "Insufficient evidence" },
};

export const FINDINGS: readonly { row: number; outcome: RowOutcome; title: string; detail: string }[] = [
  { row: 0, outcome: "verified", title: "Room rent matches estimate", detail: "Package estimate, page 2" },
  { row: 3, outcome: "confirmed", title: "CBC billed twice", detail: "Lab report shows one test" },
  { row: 4, outcome: "potential", title: "10 vials billed, 8 given", detail: "Medication chart, day 1–4" },
];

/** A canvas drawn in w × h coordinates but backed by `scale` times as many pixels, so text stays crisp up close. */
function sharpCanvas(w: number, h: number, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  return { canvas, ctx };
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBill(font: string, scale: number): HTMLCanvasElement {
  const { canvas, ctx } = sharpCanvas(BILL_PX.w, BILL_PX.h, scale);
  const ink = "#1f2a27";
  const muted = "#43514a";

  // Paper with a faint warm gradient and fibre noise.
  const paper = ctx.createLinearGradient(0, 0, 0, BILL_PX.h);
  paper.addColorStop(0, "#fffdf9");
  paper.addColorStop(1, "#f6f3ec");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, BILL_PX.w, BILL_PX.h);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(80,70,50,${Math.random() * 0.035})`;
    ctx.fillRect(Math.random() * BILL_PX.w, Math.random() * BILL_PX.h, 1.5, 1.5);
  }

  // Header.
  ctx.fillStyle = "#164d40";
  ctx.fillRect(0, 0, BILL_PX.w, 14);
  ctx.fillStyle = muted;
  ctx.font = `700 24px ${font}`;
  ctx.letterSpacing = "4px";
  ctx.fillText("FINAL HOSPITAL BILL", ROW_X0, 110);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = ink;
  ctx.font = `800 44px ${font}`;
  ctx.fillText("Sample Multispeciality Hospital", ROW_X0, 168);
  ctx.fillStyle = muted;
  ctx.font = `600 26px ${font}`;
  ctx.fillText("IP No. 00000  ·  Patient: A. Example  ·  3 days", ROW_X0, 214);

  // Hospital seal.
  ctx.strokeStyle = "rgba(22,77,64,0.35)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(ROW_X1 - 48, 140, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(22,77,64,0.45)";
  ctx.fillRect(ROW_X1 - 54, 112, 12, 56);
  ctx.fillRect(ROW_X1 - 76, 134, 56, 12);

  // Column labels.
  ctx.fillStyle = muted;
  ctx.font = `700 21px ${font}`;
  ctx.letterSpacing = "3px";
  ctx.fillText("DESCRIPTION", ROW_X0, 330);
  ctx.textAlign = "right";
  ctx.fillText("AMOUNT (₹)", ROW_X1, 330);
  ctx.textAlign = "left";
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(22,77,64,0.25)";
  ctx.fillRect(ROW_X0, 356, ROW_X1 - ROW_X0, 2);

  // Rows.
  BILL_ROWS.forEach((row, i) => {
    const mid = ROW_TOP + i * ROW_H + ROW_H / 2;
    ctx.fillStyle = ink;
    ctx.font = `600 31px ${font}`;
    ctx.fillText(row.item, ROW_X0, mid + 11);
    ctx.textAlign = "right";
    ctx.font = `700 31px ${font}`;
    ctx.fillText(row.amount, ROW_X1, mid + 11);
    ctx.textAlign = "left";
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(22,77,64,0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ROW_X0, ROW_TOP + (i + 1) * ROW_H);
    ctx.lineTo(ROW_X1, ROW_TOP + (i + 1) * ROW_H);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Total.
  const totalY = ROW_TOP + BILL_ROWS.length * ROW_H + 80;
  ctx.fillStyle = "rgba(22,77,64,0.25)";
  ctx.fillRect(ROW_X0, totalY - 52, ROW_X1 - ROW_X0, 2);
  ctx.fillStyle = muted;
  ctx.font = `700 30px ${font}`;
  ctx.fillText("Bill total (42 items)", ROW_X0, totalY);
  ctx.textAlign = "right";
  ctx.fillStyle = ink;
  ctx.font = `800 40px ${font}`;
  ctx.fillText("₹1,84,350", ROW_X1, totalY + 2);
  ctx.textAlign = "left";

  // Attachments.
  let x = ROW_X0;
  const chipY = totalY + 70;
  ctx.font = `600 22px ${font}`;
  for (const label of ["Discharge summary", "Lab reports", "Medication chart"]) {
    const w = ctx.measureText(label).width + 40;
    rounded(ctx, x, chipY, w, 46, 23);
    ctx.fillStyle = "#efede5";
    ctx.fill();
    ctx.fillStyle = muted;
    ctx.fillText(label, x + 20, chipY + 31);
    x += w + 14;
  }

  // Demonstration watermark, so the bill can never read as a real record.
  ctx.save();
  ctx.translate(BILL_PX.w / 2, BILL_PX.h - 70);
  ctx.fillStyle = "rgba(22,77,64,0.5)";
  ctx.font = `700 22px ${font}`;
  ctx.letterSpacing = "4px";
  ctx.textAlign = "center";
  ctx.fillText("DEMONSTRATION · FICTIONAL DATA", 0, 0);
  ctx.restore();

  return canvas;
}

export const CARD_PX = { w: 640, h: 220 } as const;

export function drawFindingCard(font: string, finding: (typeof FINDINGS)[number], scale: number): HTMLCanvasElement {
  const { canvas, ctx } = sharpCanvas(CARD_PX.w, CARD_PX.h, scale);
  const colour = OUTCOME_COLOURS[finding.outcome];

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CARD_PX.w, CARD_PX.h);
  ctx.fillStyle = colour.solid;
  ctx.fillRect(0, 0, 12, CARD_PX.h);

  // Status pill.
  ctx.font = `800 22px ${font}`;
  ctx.letterSpacing = "2px";
  const label = colour.label.toUpperCase();
  const pillW = ctx.measureText(label).width + 64;
  rounded(ctx, 44, 34, pillW, 46, 23);
  ctx.fillStyle = colour.soft;
  ctx.fill();
  ctx.fillStyle = colour.solid;
  ctx.beginPath();
  ctx.arc(70, 57, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(label, 88, 65);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "#1f2a27";
  ctx.font = `800 40px ${font}`;
  ctx.fillText(finding.title, 44, 138);
  ctx.fillStyle = "#43514a";
  ctx.font = `600 26px ${font}`;
  ctx.fillText(`Evidence: ${finding.detail}`, 44, 184);
  return canvas;
}

export function drawSecondaryDoc(font: string, scale: number): HTMLCanvasElement {
  const { canvas, ctx } = sharpCanvas(512, 717, scale);
  ctx.fillStyle = "#f3f1ea";
  ctx.fillRect(0, 0, 512, 717);
  ctx.fillStyle = "#43514a";
  ctx.font = `700 15px ${font}`;
  ctx.letterSpacing = "3px";
  ctx.fillText("DISCHARGE SUMMARY", 40, 64);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(31,42,39,0.16)";
  for (let i = 0; i < 16; i++) {
    const w = 260 + ((i * 97) % 170);
    ctx.fillRect(40, 110 + i * 34, w, 10);
  }
  return canvas;
}

/** Vertical gradient used for the scan beam: bright core, soft falloff, fully transparent at the edges. */
export function drawBeam(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.42, "rgba(255,255,255,0.18)");
  g.addColorStop(0.5, "rgba(255,255,255,1)");
  g.addColorStop(0.58, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  return canvas;
}

/** Soft radial blob used as a cheap, blurred drop shadow under each sheet. */
export function drawShadow(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}
