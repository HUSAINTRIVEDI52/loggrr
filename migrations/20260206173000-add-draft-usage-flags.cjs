'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('drafts', 'hasGeneratedTitle', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false
    });
    
    await queryInterface.addColumn('drafts', 'hasGeneratedPrimaryKeywords', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false
    });

    await queryInterface.addColumn('drafts', 'hasGeneratedSecondaryKeywords', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('drafts', 'hasGeneratedTitle');
    await queryInterface.removeColumn('drafts', 'hasGeneratedPrimaryKeywords');
    await queryInterface.removeColumn('drafts', 'hasGeneratedSecondaryKeywords');
  }
};
