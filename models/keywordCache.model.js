export default (sequelize, Sequelize) => {
  const KeywordCache = sequelize.define('keyword_cache', {
    cacheKey: {
      type: Sequelize.STRING,
      primaryKey: true,
      allowNull: false,
      unique: true
    },
    topic: {
      type: Sequelize.STRING,
      allowNull: false
    },
    location: {
      type: Sequelize.STRING,
      allowNull: false
    },
    result: {
      type: Sequelize.JSONB, // Using JSONB for better performance with JSON data
      allowNull: false
    },
    timestamp: {
      type: Sequelize.BIGINT,
      allowNull: false
    },
    expiresAt: {
      type: Sequelize.BIGINT,
      allowNull: false
    }
  }, {
    timestamps: true,
    tableName: 'keyword_caches',
    indexes: [
      {
        unique: true,
        fields: ['cacheKey']
      }
    ]
  });

  return KeywordCache;
};
