export default (sequelize, Sequelize) => {
  const Plans = sequelize.define('plans', {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name: {
      type: Sequelize.STRING
    },
    priceID: {
      type: Sequelize.STRING
    },
    blogCount: {
      type: Sequelize.INTEGER
    },
    fileCount: {
      type: Sequelize.INTEGER
    },
    linkCount: {
      type: Sequelize.INTEGER
    },
    plagarismCheckCount: {
      type: Sequelize.INTEGER
    },
    multiLanguage: {
      type: Sequelize.BOOLEAN
    },
    keywordResearch: {
      type: Sequelize.BOOLEAN
    },
    /// it will be array of strings like ["gpt-3.5-turbo","gemini-pro"] and it will have value from enum
    llmModels: {
      type: Sequelize.ARRAY(
        Sequelize.ENUM(
          'gpt-4o',
          'gemini-1.5-flash',
          'gemini-1.5-pro',
          'gpt-o1-mini',
          'claude_3.5_sonet',
          'gemini-2.5-flash',
          'gemini-2.5-pro',
          'gpt-5',
          'claude_4.5_sonet',
          'gpt-o4-mini'
        )
      ),
      allowNull: true
    },
    embeddingLimit: {
      type: Sequelize.INTEGER,
      allowNull: true // Set to `false` if it's a required field.
    }
  });

  return Plans;
};
