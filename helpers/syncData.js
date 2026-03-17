import { listSubscribe } from '../controller/zoho-campaign.controller.js';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';
export const handleSyncData = async () => {
  let users = await db.user.findAll();
  const currentDate = new Date();
  try {
    users.forEach(async function (user) {
      const dateDiff = currentDate - user.lastActiveAt;

      // Convert to ISO string
      const diffInDays = Math.floor(dateDiff / (1000 * 60 * 60 * 24));
      let blogCount = await db.blog.count({
        where: {
          userId: user.id
        }
      });

      if (diffInDays >= 7) {
        const futureDate = new Date();
        futureDate.setDate(currentDate.getDate() + 1);
        await listSubscribe({
          contactInfo: {
            'Contact Email': user.email,
            'Last Active At': user.lastActiveAt,
            'Last Active At 3': futureDate,
            'Last Active At 7': futureDate,
            'Blog count': blogCount
          }
        });
      } else if (diffInDays >= 3) {
        const futureDate1 = new Date();
        futureDate1.setDate(currentDate.getDate() + 1);
        const futureDate2 = new Date();
        futureDate2.setDate(currentDate.getDate() + 7 - diffInDays);
        await listSubscribe({
          contactInfo: {
            'Contact Email': user.email,
            'Last Active At': user.lastActiveAt,
            'Last Active At 3': futureDate1,
            'Last Active At 7': futureDate2,
            'Blog count': blogCount
          }
        });
      } else {
        const futureDate1 = new Date();
        futureDate1.setDate(currentDate.getDate() + 3 - diffInDays);
        const futureDate2 = new Date();
        futureDate2.setDate(currentDate.getDate() + 7 - diffInDays);
        await listSubscribe({
          contactInfo: {
            'Contact Email': user.email,
            'Last Active At': user.lastActiveAt,
            'Last Active At 3': futureDate1,
            'Last Active At 7': futureDate2,
            'Blog count': blogCount
          }
        });
      }
      // console.log(blogCount);
      // await listSubscribe({
      //   contactInfo: {
      //     'Contact Email': user.email,
      //     'Last Active At': formattedDate,
      //     'Last Active At 3': formattedThreeDays,
      //     'Last Active At 7': formattedSevenDays
      //   }
      // });
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: 'handleUsage'
      },
      {
        developerError: 'Error in handle sync data'
      }
    );
  }
};
handleSyncData();
