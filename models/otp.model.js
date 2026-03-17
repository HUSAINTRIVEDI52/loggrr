export default (sequelize, Sequelize) => {
  const Otp = sequelize.define('otps', {
    id: {
      type: Sequelize.UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4
    },
    mobileNumber: {
      type: Sequelize.STRING,
      allowNull: false
    },
    otp: {
      type: Sequelize.STRING,
      allowNull: false
    },
    expiresAt: {
      type: Sequelize.DATE,
      allowNull: false
    }
  });

  return Otp;
};
