/**
 * tomato controller
 */

import { factories } from "@strapi/strapi";
import { google } from "googleapis";
import fs from "fs";
import path from "path";

import { generateLabelPdf } from "./generate-labels";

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
        for (const [index, row] of rows.entries()) {
          const [name, description] = row; // Adjust based on your sheet structure

          // Use the TomatoService to create or update the entity
          await strapi.service("api::tomato.tomato").createOrUpdate(
            { externalId: index.toString() }, // Filters
            { externalId: index.toString(), name, description } // Data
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
