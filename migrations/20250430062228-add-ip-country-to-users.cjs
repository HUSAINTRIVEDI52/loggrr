"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableObj = await queryInterface.describeTable('users');
      if (!tableObj.ipAddress) {
        await queryInterface.addColumn('users', 'ipAddress', {
          type: Sequelize.STRING,
          allowNull: true
        });
      }
      if (!tableObj.country) {
        await queryInterface.addColumn('users', 'country', {
          type: Sequelize.STRING,
          allowNull: true
        });
      }
    } catch (e) {
      console.log('Error adding columns (likely already exist):', e);
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("users", "ipAddress");
    await queryInterface.removeColumn("users", "country");
  },
};
