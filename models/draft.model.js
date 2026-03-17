import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Draft = sequelize.define('draft', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4
    },
    // Add a userId column as a foreign key
    userId: {
      type: DataTypes.UUID,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    topic: {
      type: Sequelize.STRING
    },
    location: {
      type: Sequelize.STRING
    },
    primaryKeyword: {
      type: Sequelize.STRING
    },
    title: {
      type: Sequelize.STRING
    },
    referenceLink: {
      type: Sequelize.STRING
    },
    secondaryKeywords: {
      type: Sequelize.ARRAY(Sequelize.STRING),
      allowNull: true
    },
    internalLinks: {
      type: Sequelize.ARRAY(Sequelize.JSON),
      allowNull: true
    },
    // writingStyle: {
    //   type: Sequelize.STRING,
    // },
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
    deletedAt: {
      type: DataTypes.DATE
    },
    visitedstep: {
      type: Sequelize.INTEGER,
      allowNull: true
    },
    referencedata: {
      type: Sequelize.ARRAY(Sequelize.JSON),
      allowNull: true
    },
    outline: {
      type: Sequelize.TEXT, // New column for storing outline text
      allowNull: true
    },
    hasGeneratedTitle: {
      type: Sequelize.BOOLEAN,
      defaultValue: false
    },
    hasGeneratedPrimaryKeywords: {
      type: Sequelize.BOOLEAN,
      defaultValue: false
    },
    hasGeneratedSecondaryKeywords: {
      type: Sequelize.BOOLEAN,
      defaultValue: false
    },
    outlineRegeneratedCount: {
      type: Sequelize.INTEGER,
      defaultValue: 0
    }
  });

  // Establish the association between Blog and User models
  //   Blog.belongsTo(userModel, { foreignKey: "userId" });

  return Draft;
};
