import cron from 'node-cron';
import db from '../models/index.js';
import { addTagToContact } from '../controller/campaign.controller.js';

// Function to find inactive users
const findInactiveUsers = async () => {
  try {
    const users = await db.user.findAll({
      attributes: ['username', 'lastActiveAt', 'contactId', 'id'],
      raw: true
    });
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    users.forEach(async (user) => {
      // Check for users inactive for 2 days (existing logic)
      if (user.lastActiveAt < sevenDaysAgo) {
        const tag = await db.tag.findOne({
          where: { slug: 'inactive-user' }
        });
        let result = await db.campaign.findOne({
          where: {
            contactId: user.contactId,
            tagId: tag.dataValues.tagId,
            deletedAt: { [db.Sequelize.Op.eq]: null }
          },
          order: [['createdAt', 'DESC']]
        });
        if (!result) {
          const contactTag = await addTagToContact(tag.dataValues, user.contactId);
          await db.campaign.create({
            contactId: Number(contactTag.data.contactTag.contact),
            tagId: Number(contactTag.data.contactTag.tag),
            contactTagId: Number(contactTag.data.contactTag.id)
          });
        }
      }

      // Check for users with one blog and inactive for 3 days (new logic)
      if (user.lastActiveAt < threeDaysAgo) {
        // Count blogs for this user
        const blogCount = await db.blog.count({
          where: {
            userId: user.id,
            deletedAt: { [db.Sequelize.Op.eq]: null }
          }
        });

        // If user has exactly one blog and inactive for 3 days
        if (blogCount === 1) {
          const oneBlogInactiveTag = await db.tag.findOne({
            where: { slug: 'one-blog-inactive' }
          });

          if (oneBlogInactiveTag) {
            let existingTag = await db.campaign.findOne({
              where: {
                contactId: user.contactId,
                tagId: oneBlogInactiveTag.dataValues.tagId,
                deletedAt: { [db.Sequelize.Op.eq]: null }
              },
              order: [['createdAt', 'DESC']]
            });

            if (!existingTag) {
              const contactTag = await addTagToContact(oneBlogInactiveTag.dataValues, user.contactId);
              await db.campaign.create({
                contactId: Number(contactTag.data.contactTag.contact),
                tagId: Number(contactTag.data.contactTag.tag),
                contactTagId: Number(contactTag.data.contactTag.id)
              });
            }
          }
        }
      }
    });
  } catch (error) {
    console.error('Error fetching inactive users:', error);
  }
};

// Schedule the cron job to run every day at midnight
cron.schedule('*/1 * * * *', () => {
  console.log('Running job to check inactive users...');
  findInactiveUsers();
});

console.log('Cron job scheduled to run at midnight daily.');
