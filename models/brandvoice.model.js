import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Brand = sequelize.define('brand_voice', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4 // Use UUIDV4 to generate UUIDs
    },
    // Add a userId column as a foreign key
    userId: {
      type: DataTypes.UUID,
      references: {
        model: 'users', // Reference the User model
        key: 'id' // Reference the id column of the User model
      }
    },
    name: {
      type: DataTypes.STRING
    },
    voiceType: {
      type: DataTypes.ENUM('URL', 'FILE', 'TEXT'),
      allowNull: false
    },
    voiceContentUrl: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        isUrl: true,
        notEmpty: true
      }
    },
    voiceContentFilePath: {
      type: DataTypes.STRING,
      allowNull: true
    },
    voiceContentText: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    brandVoice: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    deletedAt: {
      type: DataTypes.DATE
    }
  });

  Brand.beforeCreate((brand) => {
    if (!brand.id) {
      brand.id = DataTypes.UUIDV4();
    }
  });
  return Brand;
};
