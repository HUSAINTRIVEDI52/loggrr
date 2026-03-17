export default (sequelize, Sequelize) => {
  const UserUsage = sequelize.define("user_usages", {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    userId: {
      type: Sequelize.UUID,
      references: {
        model: "users", // Reference the User model
        key: "id", // Reference the id column of the User model
      },
    },
    blogCreated: {
      type: Sequelize.INTEGER,
    },
    blogLimit: {
      type: Sequelize.INTEGER,
    },
    plagarismChecked: {
      type: Sequelize.INTEGER,
    },
    plagarismCheckLimit: {
      type: Sequelize.INTEGER,
    },
  });
  return UserUsage;
};
