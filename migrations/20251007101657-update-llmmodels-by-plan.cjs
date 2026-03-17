'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      UPDATE "plans"
      SET "llmModels" = ARRAY[
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gpt-5',
        'claude_4.5_sonnet',
        'o4-mini'
      ]::"enum_plans_llmModels"[]
      WHERE "name" IN ('Agency', 'Pro');
    `);

    // Basic
    await queryInterface.sequelize.query(`
      UPDATE "plans"
      SET "llmModels" = ARRAY[
        'gemini-2.5-flash',
        'gemini-2.5-pro'
      ]::"enum_plans_llmModels"[]
      WHERE "name" = 'Basic';
    `);

    // Free
    await queryInterface.sequelize.query(`
      UPDATE "plans"
      SET "llmModels" = ARRAY[
        'gemini-2.5-flash'
      ]::"enum_plans_llmModels"[]
      WHERE "name" = 'Free';
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      UPDATE "plans"
      SET "llmModels" = NULL;
    `);
  }
};
