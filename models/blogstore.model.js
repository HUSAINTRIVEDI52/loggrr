import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Blog = sequelize.define('blogs', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4
    },
    // Add a userId column as a foreign key
    userId: {
      type: DataTypes.UUID,
      references: {
        model: 'users', // Reference the User model
        key: 'id' // Reference the id column of the User model
      }
    },
    title: {
      type: Sequelize.STRING
    },
    plagarisedCount: {
      type: Sequelize.INTEGER
    },
    referenceLink: {
      type: Sequelize.STRING
    },
    secondaryKeywords: {
      type: Sequelize.STRING
    },
    internalLinks: {
      type: Sequelize.STRING
    },
    language: {
      type: DataTypes.ARRAY(DataTypes.TEXT)
    },
    brandVoice: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'brand_voices',
        key: 'id'
      }
    },
    aiPersona: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'ai_personas',
        key: 'id'
      }
    },
    words: {
      type: DataTypes.ARRAY(Sequelize.INTEGER),
      allowNull: true
    },
    characters: {
      type: DataTypes.ARRAY(Sequelize.INTEGER),
      allowNull: true
    },
    primaryMetric: {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: 'words'
    },
    displayValue: {
      type: DataTypes.ARRAY(Sequelize.INTEGER),
      allowNull: true
    },
    readingTime: {
      type: DataTypes.ARRAY(Sequelize.INTEGER),
      allowNull: true
    },
    content: {
      type: DataTypes.ARRAY(DataTypes.TEXT), // This stores multiple text entries in an array
      allowNull: false
    },
    deletedAt: {
      type: DataTypes.DATE
    }
  });

  // Establish the association between Blog and User models
  //   Blog.belongsTo(userModel, { foreignKey: "userId" });

  return Blog;
};
