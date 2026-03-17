import { all } from 'axios';
import { UUID } from 'sequelize';

export default (sequelize, Sequelize) => {
  const User = sequelize.define('users', {
    id: {
      type: UUID,
      primaryKey: true,
      defaultValue: Sequelize.UUIDV4 // Use UUIDV4 to generate UUIDs
    },
    username: {
      type: Sequelize.STRING
    },
    firstName: {
      type: Sequelize.STRING,
      allowNull: true
    },
    lastName: {
      type: Sequelize.STRING,
      allowNull: true
    },
    email: {
      type: Sequelize.STRING,
      unique: true // Enforce uniqueness constraint
    },
    profilePhoto: {
      type: Sequelize.STRING
    },
    password: {
      type: Sequelize.STRING
    },
    customerId: {
      type: Sequelize.STRING
    },
    subscriptionId: {
      type: Sequelize.STRING
    },
    planId: {
      type: Sequelize.STRING
    },
    planExpiry: {
      type: Sequelize.DATE
    },
    contactId: {
      type: Sequelize.INTEGER
    },
    isNew: {
      type: Sequelize.BOOLEAN
    },
    language: {
      type: Sequelize.ENUM('en', 'es', 'zh', 'zh-HK', 'de'),
      allowNull: false,
      defaultValue: 'en'
    },
    model: {
      type: Sequelize.ENUM(
        'gpt-4o',
        'gemini-1.5-flash',
        'gemini-1.5-pro',
        'gpt-o1-mini',
        'claude_3.5_sonet',
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gpt-5',
        'claude_4.5_sonnet',
        'o4-mini'
      ),
      allowNull: false,
      defaultValue: 'gemini-2.5-flash'
    },
    lastActiveAt: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
    },
    ipAddress: {
      type: Sequelize.STRING,
      allowNull: true
    },
    country: {
      type: Sequelize.STRING,
      allowNull: true
    },
    mobileNumber: {
      type: Sequelize.STRING,
      allowNull: true
    },
    isMobileVerified: {
      type: Sequelize.BOOLEAN,
      defaultValue: false
    }
  });

  return User;
};
