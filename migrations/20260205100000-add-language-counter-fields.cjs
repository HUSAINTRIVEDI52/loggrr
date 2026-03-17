'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Add new fields for multi-language word/character counting
    await queryInterface.addColumn('blogs', 'characters', {
      type: Sequelize.ARRAY(Sequelize.INTEGER),
      allowNull: true,
      comment: 'Character count (especially for Chinese/Cantonese)'
    });
    
    await queryInterface.addColumn('blogs', 'primaryMetric', {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: 'words',
      comment: 'Primary metric to display: "words" or "characters"'
    });
    
    await queryInterface.addColumn('blogs', 'displayValue', {
      type: Sequelize.ARRAY(Sequelize.INTEGER),
      allowNull: true,
      comment: 'The value to display in UI (either words or characters based on language)'
    });
    
    await queryInterface.addColumn('blogs', 'readingTime', {
      type: Sequelize.ARRAY(Sequelize.INTEGER),
      allowNull: true,
      comment: 'Estimated reading time in minutes'
    });
  },

  async down(queryInterface, Sequelize) {
    // Rollback: remove the added columns
    await queryInterface.removeColumn('blogs', 'characters');
    await queryInterface.removeColumn('blogs', 'primaryMetric');
    await queryInterface.removeColumn('blogs', 'displayValue');
    await queryInterface.removeColumn('blogs', 'readingTime');
  }
};
