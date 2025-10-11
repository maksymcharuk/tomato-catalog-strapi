/**
 * tomato service
 */

import { factories } from "@strapi/strapi";

export default factories.createCoreService(
  "api::tomato.tomato",
  ({ strapi }) => ({
    /**
     * Create or update a Tomato entity
     * @param {Object} filters - The filters to find the entity (e.g., { name })
     * @param {Object} data - The data to create or update
     * @returns {Promise<Object>} - The created or updated entity
     */
    async createOrUpdate(filters, data) {
      // Check if an entity exists with the given filters
      const existingEntity = await strapi
        .documents("api::tomato.tomato")
        .findFirst({ filters });

      if (existingEntity) {
        console.log(`Updating existing entity: ${existingEntity.documentId}`);
        // Update the existing entity
        return strapi.documents("api::tomato.tomato").update({
          documentId: existingEntity.documentId,
          data,
          status: "published",
        });
      } else {
        console.log("Creating new entity");
        // Create a new entity
        return strapi
          .documents("api::tomato.tomato")
          .create({ data, status: "published" });
      }
    },
  })
);
