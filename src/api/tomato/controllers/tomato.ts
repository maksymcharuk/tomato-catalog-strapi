/**
 * tomato controller
 */

import { factories } from "@strapi/strapi";
import { google } from "googleapis";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "fs";
import path from "path";

async function generateLabelPdf(labels: any[]): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit); // Register fontkit

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  // Load the custom font
  const fontBytes = fs.readFileSync(
    path.join(__dirname, "../../../../../public/fonts/Roboto_Variable_Font.ttf")
  );

  // === GRID CONFIG ===
  const cols = 5;
  const rows = 7;
  const cellWidth = width / cols;
  const cellHeight = height / rows;

  // === FONT CONFIG ===
  const font = await pdfDoc.embedFont(fontBytes);
  const titleFontSizeBase = 14;
  const descFontSizeBase = 10;

  // Helper: wrap text into multiple lines
  function wrapText(
    text: string,
    maxWidth: number,
    fontSize: number
  ): string[] {
    const words = text.split(" ");
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const testLine = line ? `${line} ${w}` : w;
      const textWidth = font.widthOfTextAtSize(testLine, fontSize);
      if (textWidth > maxWidth && line) {
        lines.push(line);
        line = w;
      } else {
        line = testLine;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  labels.forEach((label, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);

    const x = col * cellWidth;
    const y = height - (row + 1) * cellHeight;

    // Draw border
    page.drawRectangle({
      x,
      y,
      width: cellWidth,
      height: cellHeight,
      borderColor: rgb(0.85, 0.85, 0.85),
      borderWidth: 1,
    });

    // Sub-boxes for title and description
    const titleBoxY = y + cellHeight * 0.65;
    const titleBoxHeight = cellHeight * 0.35;
    const descBoxY = y;
    const descBoxHeight = cellHeight * 0.65;

    // === TITLE ===
    const maxTitleLines = 2;
    let titleFontSize = titleFontSizeBase;
    let titleLines: string[] = [];

    do {
      titleLines = wrapText(label.title, cellWidth * 0.9, titleFontSize);
      const titleHeight = titleLines.length * (titleFontSize + 2);
      if (
        titleLines.length > maxTitleLines ||
        titleHeight > titleBoxHeight * 0.9
      ) {
        titleFontSize -= 1;
      } else break;
    } while (titleFontSize > 6);

    const totalTitleHeight =
      titleLines.length * titleFontSize + (titleLines.length - 1) * 2;
    const titleStartY =
      titleBoxY + titleBoxHeight / 2 + totalTitleHeight / 2 - titleFontSize;

    titleLines.forEach((line, idx) => {
      const textWidth = font.widthOfTextAtSize(line, titleFontSize);
      const textX = x + cellWidth / 2 - textWidth / 2;
      const textY = titleStartY - idx * (titleFontSize + 2);
      page.drawText(line, {
        x: textX,
        y: textY,
        size: titleFontSize,
        font,
        color: rgb(0, 0, 0),
      });
    });

    // === DESCRIPTION ===
    let descFontSize = descFontSizeBase;
    let descLines: string[] = [];

    do {
      descLines = wrapText(label.description, cellWidth * 0.9, descFontSize);
      const descHeight = descLines.length * (descFontSize + 2);
      if (descHeight > descBoxHeight * 0.9) {
        descFontSize -= 0.5;
      } else break;
    } while (descFontSize > 6);

    const totalDescHeight =
      descLines.length * descFontSize + (descLines.length - 1) * 2;
    const descStartY =
      descBoxY + descBoxHeight / 2 + totalDescHeight / 2 - descFontSize;

    descLines.forEach((line, idx) => {
      const textWidth = font.widthOfTextAtSize(line, descFontSize);
      const textX = x + cellWidth / 2 - textWidth / 2;
      const textY = descStartY - idx * (descFontSize + 2);
      page.drawText(line, {
        x: textX,
        y: textY,
        size: descFontSize,
        font,
        color: rgb(0, 0, 0),
      });
    });
  });

  const tmpDir = path.join(__dirname, "../../../../tmp");
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  const filename = `labels-${Date.now()}.pdf`;
  const filePath = path.join(tmpDir, filename);
  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(filePath, pdfBytes);

  return filePath;
}

export default factories.createCoreController(
  "api::tomato.tomato",
  ({ strapi }) => ({
    async importFromGoogleSheet(ctx) {
      try {
        const sheetId = process.env.GOOGLE_SHEET_ID;
        const apiKey = process.env.GOOGLE_API;

        // Fetch data from Google Sheets
        const sheets = google.sheets({ version: "v4", auth: apiKey });
        const response = await sheets.spreadsheets.values.get({
          spreadsheetId: sheetId,
          range: "Sheet1!A:Z", // Adjust range as needed
        });

        const rows = response.data.values;

        // Parse rows and upsert Tomato entities
        for (const row of rows) {
          const [name, description] = row; // Adjust based on your sheet structure

          // Use the TomatoService to create or update the entity
          await strapi.service("api::tomato.tomato").createOrUpdate(
            { name }, // Filters
            { name, description } // Data
          );
        }

        ctx.send({ message: "Import successful" });
      } catch (error) {
        console.error("Error importing data from Google Sheets:", error);
        ctx.throw(500, "Failed to import data", { error });
      }
    },

    async labels(ctx) {
      try {
        const tomatoes = await strapi.service("api::tomato.tomato").find();
        const labels = tomatoes.results.map((tomato: any) => ({
          title: tomato.name,
          description: tomato.description,
          logoBase64: tomato.logoBase64 || null,
        }));

        const filePath = await generateLabelPdf(labels);

        ctx.set(
          "Content-disposition",
          `attachment; filename=${path.basename(filePath)}`
        );
        ctx.set("Content-type", "application/pdf");
        ctx.body = fs.createReadStream(filePath);

        setTimeout(() => fs.unlink(filePath, () => {}), 60000); // delete after 1 min
      } catch (err: any) {
        console.error(err);
        ctx.throw(500, "Failed to generate labels PDF");
      }
    },

    async label(ctx) {
      try {
        const { id } = ctx.params;

        if (!id) {
          ctx.throw(400, "ID is required");
        }

        const tomato = await strapi.service("api::tomato.tomato").findOne(id);

        if (!tomato) {
          ctx.throw(404, "Tomato not found");
        }

        const labels = Array.from({ length: 35 }, () => ({
          title: tomato.name,
          description: tomato.description,
          logoBase64: tomato.logoBase64 || null,
        }));

        const filePath = await generateLabelPdf(labels);

        ctx.set(
          "Content-disposition",
          `attachment; filename=${path.basename(filePath)}`
        );
        ctx.set("Content-type", "application/pdf");
        ctx.body = fs.createReadStream(filePath);

        setTimeout(() => fs.unlink(filePath, () => {}), 60000); // delete after 1 min
      } catch (err: any) {
        console.error(err);
        ctx.throw(500, "Failed to generate label PDF");
      }
    },
  })
);
