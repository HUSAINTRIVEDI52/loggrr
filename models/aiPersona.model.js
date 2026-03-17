import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Persona = sequelize.define('ai_persona', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4 // Use UUIDV4 to generate UUIDs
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
    aiPersona: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    deletedAt: {
      type: DataTypes.DATE
    }
  });
  Persona.beforeCreate((persona) => {
    if (!persona.id) {
      persona.id = DataTypes.UUIDV4();
    }
  });

  return Persona;
};
