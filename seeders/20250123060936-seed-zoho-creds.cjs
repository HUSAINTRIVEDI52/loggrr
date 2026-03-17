"use strict";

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
    await queryInterface.bulkInsert("zohoCreds", [
      {
        refreshToken:
          "1000.0489d7fd7c41e2aa672c0c11585ff9cc.d9cb912d078d9f402fe9c0affb32568f",
        accessToken:
          "Zoho-oauthtoken 1000.3cbe7bc3a274c54e56e6ab6b377b6f52.927d00d11b6a919400d93c6414f03e8a",
        clientId: "1000.F9PJ3Q60AA5RZ8JH4P0EMED4SYYG4U",
        clientSecret: "66a84fc90e1f7a488aadf73e1005e2afc1ea6e0129",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    /**
     * Add commands to revert seed here.
     *
     * Example:
     * await queryInterface.bulkDelete('People', null, {});
     */
    await queryInterface.bulkDelete("zohoCreds", null, {});
  },
};
