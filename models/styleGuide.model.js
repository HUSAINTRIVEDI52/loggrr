import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Style = sequelize.define('style_guide', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4
    },
    userId: {
      type: DataTypes.UUID,
      references: {
        model: 'users', // Reference the User model
        key: 'id' // Reference the id column of the User model
      }
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    styleGuide: {
      type: DataTypes.STRING,
      allowNull: false
    },
    deletedAt: {
      type: DataTypes.DATE
    }
  });

  return Style;
};
