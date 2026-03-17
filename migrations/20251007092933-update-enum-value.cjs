'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_users_model" ADD VALUE IF NOT EXISTS 'gemini-2.5-flash';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_users_model" ADD VALUE IF NOT EXISTS 'gemini-2.5-pro';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_users_model" ADD VALUE IF NOT EXISTS 'gpt-5';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_users_model" ADD VALUE IF NOT EXISTS 'claude_4.5_sonnet';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_users_model" ADD VALUE IF NOT EXISTS 'o4-mini';
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_users_model_new" AS ENUM (
        'gpt-4o',
        'gemini-1.5-flash',
        'gemini-1.5-pro',
        'gpt-o1-mini',
        'claude_3.5_sonet'
      );

      ALTER TABLE "users"
        ALTER COLUMN "model"
        TYPE "enum_users_model_new"
        USING "model"::text::"enum_users_model_new";

      DROP TYPE "enum_users_model";
      ALTER TYPE "enum_users_model_new" RENAME TO "enum_users_model";
    `);
  }
};
