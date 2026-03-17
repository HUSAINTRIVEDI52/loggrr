'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_plans_llmModels" ADD VALUE IF NOT EXISTS 'gemini-2.5-flash';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_plans_llmModels" ADD VALUE IF NOT EXISTS 'gemini-2.5-pro';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_plans_llmModels" ADD VALUE IF NOT EXISTS 'gpt-5';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_plans_llmModels" ADD VALUE IF NOT EXISTS 'claude_4.5_sonnet';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_plans_llmModels" ADD VALUE IF NOT EXISTS 'o4-mini';
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_plans_llmModels_new" AS ENUM (
        'gpt-4o',
        'gemini-1.5-flash',
        'gemini-1.5-pro',
        'gpt-o1-mini',
        'claude_3.5_sonet'
      );

      ALTER TABLE "plans"
        ALTER COLUMN "llmModels"
        TYPE "enum_plans_llmModels_new"[]
        USING "llmModels"::text::"enum_plans_llmModels_new"[];

      DROP TYPE "enum_plans_llmModels";

      ALTER TYPE "enum_plans_llmModels_new" RENAME TO "enum_plans_llmModels";
    `);
  }
};
