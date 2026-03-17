import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Campaign = sequelize.define('campaign', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4 // Use UUIDV4 to generate UUIDs
    },
    contactId: {
      type: Sequelize.INTEGER
    },
    tagId: {
      type: Sequelize.INTEGER
    },
    contactTagId: {
      type: Sequelize.INTEGER
    },
    deletedAt: {
      type: DataTypes.DATE
    }
  });
  Campaign.beforeCreate((campaign) => {
    if (!campaign.id) {
      campaign.id = DataTypes.UUIDV4();
    }
  });

  return Campaign;
};
