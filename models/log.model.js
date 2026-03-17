import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Log = sequelize.define('log', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    // Add a userId column as a foreign key
    userId: {
      type: DataTypes.UUID,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    message: {
      type: Sequelize.STRING,
      allowNull: false
    },
    event: {
      type: Sequelize.ARRAY(
        Sequelize.ENUM(
          'BLOG_CREATED',
          'BLOG_DELETED',
          'BLOG_COUNT_ADDED',
          'BRAND_VOICE_ADDED',
          'REGENERATION_USED',
          'REGENERATION_COUNT_ADDED',
          'PLAGIARISM_CHECK_USED',
          'PLAGIARISM_CHECK_COUNT_ADDED'
        )
      ),
      allowNull: false
    },
    count: {
      type: Sequelize.INTEGER,
      allowNull: true
    },
    totalCount: {
      type: Sequelize.INTEGER,
      allowNull: true
    }
  });

  return Log;
};
