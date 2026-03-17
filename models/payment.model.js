import { UUID, INTEGER } from "sequelize";

export default (sequelize, Sequelize) => {
  const Payment = sequelize.define("payments", {
    id: {
      type: UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4, // Use UUIDV4 to generate UUIDs
    },
    // Add a userId column as a foreign key
    userId: {
      type: UUID,
      references: {
        model: "users", // Reference the User model
        key: "id", // Reference the id column of the User model
      },
    },
    planId: {
      type: Sequelize.STRING,
    },
    subscriptionId: {
      type: Sequelize.STRING,
    },
    status: {
      type: Sequelize.STRING,
    },
    startAt: {
      type: INTEGER,
    },
    endAt: {
      type: INTEGER,
    },
  });

  // Establish the association between User and Blog models
  // User.hasMany(Blog, { foreignKey: "userId" });

  return Payment;
};
