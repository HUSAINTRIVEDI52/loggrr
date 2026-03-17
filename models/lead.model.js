import { DataTypes } from "sequelize";

export default (sequelize, Sequelize) => {
  const Lead = sequelize.define("leads", {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    // Add a userId column as a foreign key
    userId: {
      type: DataTypes.UUID,
      references: {
        model: "users", // Reference the User model
        key: "id", // Reference the id column of the User model
      },
    },
    identity: {
      type: Sequelize.STRING,
      allowNull: false, // Make identity required
    },
    role: {
      type: Sequelize.STRING,
      allowNull: false, // Make identity required
    },
    search: {
      type: Sequelize.STRING,
      allowNull: false, // Make identity required
    },
  });

  return Lead;
};
