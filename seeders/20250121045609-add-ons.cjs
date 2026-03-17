'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    /**
     * Add seed commands here.
     *
     * Example:
     * await queryInterface.bulkInsert('People', [{
     *   name: 'John Doe',
     *   isBetaMember: false
     * }], {});
     */

    await queryInterface.bulkInsert('add_ons', [
      {
        name: 'Blog',
        priceID: 'price_1Sshku5fjFxoHrjSCddQnS5C',
        createdAt: new Date(),
        updatedAt: new Date()
      },

      {
        name: 'Plagiarism Check',
        priceID: 'price_1Sshkv5fjFxoHrjSQmwwtfaS',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);
  },

  async down(queryInterface, Sequelize) {
    /**
     * Add commands to revert seed here.
     *
     * Example:
     * await queryInterface.bulkDelete('People', null, {});
     */
    await queryInterface.bulkDelete('add_ons', null, {});
  }
};
