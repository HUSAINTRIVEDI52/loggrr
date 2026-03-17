export default (sequelize, Sequelize) => {
  const AddOn = sequelize.define("add_ons", {
    id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: Sequelize.STRING,
    },
    priceID: {
      type: Sequelize.STRING,
    },
  });

  return AddOn;
};
