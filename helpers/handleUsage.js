import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';
export const handleUsage = async (
  blogCount,
  plagiarismCheckCount,
  totalBlogCount,
  totalPlagiarismCheckCount,
  userId,
  message
) => {
  let user;
  try {
    /// get the user
    user = await db.user.findOne({
      where: {
        id: userId
      }
    });
    const event = [];
    if (blogCount > 0) {
      event.push({
        type: 'BLOG_COUNT_ADDED',
        count: blogCount,
        totalCount: totalBlogCount,
        message: `Blog count added ${message}`
      });
    }
    if (plagiarismCheckCount > 0) {
      event.push({
        type: 'PLAGIARISM_CHECK_COUNT_ADDED',
        count: plagiarismCheckCount,
        totalCount: totalPlagiarismCheckCount,
        message: `Plagiarism check count added ${message}`
      });
    }

    /// iterate event array and update the logs table
    event.forEach(async (e) => {
      await db.logs.create({
        userId: userId,
        message: `${e.message}`,
        event: [e.type],
        count: e.count,
        totalCount: e.totalCount
      });
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: 'handleUsage'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error in handleUsage'
      }
    );
  }
};
