export default (sequelize, Sequelize) => {
  const ZohoCreds = sequelize.define("zohoCreds", {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    refreshToken: {
      type: Sequelize.STRING,
    },
    accessToken: {
      type: Sequelize.STRING,
    },
    clientId: {
      type: Sequelize.STRING,
    },
    clientSecret: {
      type: Sequelize.STRING,
    },
  });

  return ZohoCreds;
};
