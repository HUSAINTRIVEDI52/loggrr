import { DataTypes } from "sequelize";

export default (sequelize, Sequelize) => {
  const Feedback = sequelize.define("feedback", {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4, // Use UUIDV4 to generate UUIDs
    },
    userId: {
      type: DataTypes.UUID,
      references: {
        model: "users", // Reference the User model
        key: "id", // Reference the id column of the User model
      },
    },
    comment: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    feedback: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    deletedAt: {
      type: DataTypes.DATE,
    },
  });
  Feedback.beforeCreate((persona) => {
    if (!persona.id) {
      persona.id = DataTypes.UUIDV4();
    }
  });

  return Feedback;
};
