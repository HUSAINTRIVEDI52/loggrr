import { DataTypes } from 'sequelize';

export default (sequelize, Sequelize) => {
  const Tag = sequelize.define('tag', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4 // Use UUIDV4 to generate UUIDs
    },
    tagId: {
      type: Sequelize.INTEGER
    },
    name: {
      type: DataTypes.TEXT
    },
    slug: {
      type: DataTypes.STRING
    },
    subscriber_count: {
      type: Sequelize.INTEGER
    }
  });
  Tag.beforeCreate((tag) => {
    if (!tag.id) {
      tag.id = DataTypes.UUIDV4();
    }
  });

  return Tag;
};
