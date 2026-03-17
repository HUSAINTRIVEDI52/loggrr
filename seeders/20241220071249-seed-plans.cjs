'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  //// to run this file here is the command ############ npx sequelize-cli db:seed --seed ./seeders/20241220071249-seed-plans.cjs --config config/config.cjs ########
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert('plans', [
      {
        name: 'Free',
        priceID: 'price_1Sshkw5fjFxoHrjSqC4JjnBq',
        blogCount: 1,
        fileCount: 0,
        linkCount: 0,
        plagarismCheckCount: 0,
        multiLanguage: false,
        keywordResearch: true,
        llmModels: Sequelize.literal(`ARRAY['gemini-1.5-flash']::"enum_plans_llmModels"[]`),
        embeddingLimit: 10000,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: 'Basic',
        priceID: 'price_1Sshkw5fjFxoHrjSvetjKU3F',
        blogCount: 5,
        fileCount: 4,
        linkCount: 0,
        plagarismCheckCount: 0,
        multiLanguage: false,
        keywordResearch: true,
        llmModels: Sequelize.literal(`ARRAY['gemini-1.5-flash', 'gemini-1.5-pro']::"enum_plans_llmModels"[]`),
        embeddingLimit: 30000,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: 'Pro',
        priceID: 'price_1Sshkw5fjFxoHrjSwJvuMaaG',
        blogCount: 10,
        fileCount: 10,
        linkCount: 10,
        plagarismCheckCount: 10,
        multiLanguage: true,
        keywordResearch: true,
        llmModels: Sequelize.literal(
          `ARRAY['gemini-1.5-flash', 'gemini-1.5-pro', 'gpt-4o', 'claude_3.5_sonet', 'gpt-o1-mini']::"enum_plans_llmModels"[]`
        ),
        embeddingLimit: 100000,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        name: 'Agency',
        priceID: 'price_1Sshkv5fjFxoHrjSga6x0jSY',
        blogCount: 50,
        fileCount: 10,
        linkCount: 10,
        plagarismCheckCount: 50,
        multiLanguage: true,
        keywordResearch: true,
        llmModels: Sequelize.literal(
          `ARRAY['gemini-1.5-flash', 'gemini-1.5-pro', 'gpt-4o', 'claude_3.5_sonet', 'gpt-o1-mini']::"enum_plans_llmModels"[]`
        ),
        embeddingLimit: 100000,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('plans', null, {});
  }
};
