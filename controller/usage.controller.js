import { Op } from 'sequelize';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';

export const getUsage = async (req, res) => {
  let user;
  try {
    user = await db.user.findOne({
      where: { id: req.query.userId }
    });
    const usage = await db.user_usages.findOne({
      where: { userId: req.query.userId }
    });

    return res.status(200).json(usage);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getUsage' },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error fetching usage data for user ${user?.username}`
      }
    );
    return res.status(500).json({ message: 'Error fetching usage data.' });
  }
};

// 'BLOG_CREATED',
//   'BLOG_DELETED',
//   'BLOG_COUNT_ADDED',
//   'BRAND_VOICE_ADDED',
//   'REGENERATION_USED',
//   'REGENERATION_COUNT_ADDED',
//   'PLAGIARISM_CHECK_USED',
//   'PLAGIARISM_CHECK_COUNT_ADDED';
export const getUsageLog = async (req, res) => {
  let user;
  try {
    user = await db.user.findOne({
      where: { id: req.query.userId }
    });
    const usageBlogLogs = await db.logs.findAll({
      where: {
        userId: req.query.userId,
        [Op.or]: [{ event: { [Op.contains]: ['BLOG_CREATED'] } }, { event: { [Op.contains]: ['BLOG_COUNT_ADDED'] } }]
      },
      order: [['createdAt', 'DESC']]
    });
    const usageRegLogs = await db.logs.findAll({
      where: {
        userId: req.query.userId,
        [Op.or]: [
          { event: { [Op.contains]: ['REGENERATION_USED'] } },
          { event: { [Op.contains]: ['REGENERATION_COUNT_ADDED'] } }
        ]
      },
      order: [['createdAt', 'DESC']]
    });
    const usagePlagLogs = await db.logs.findAll({
      where: {
        userId: req.query.userId,
        [Op.or]: [
          { event: { [Op.contains]: ['PLAGIARISM_CHECK_USED'] } },
          { event: { [Op.contains]: ['PLAGIARISM_CHECK_COUNT_ADDED'] } }
        ]
      },
      order: [['createdAt', 'DESC']]
    });

    return res.status(200).json([usageBlogLogs, usageRegLogs, usagePlagLogs]);
  } catch (error) {
    await sendErrorToDiscord(
      { error: error, methodName: 'getUsageLog' },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error fetching usage log for user ${user?.username}`
      }
    );
    return res.status(500).json({ message: 'Error fetching usage log.' });
  }
};

export const getDailyUsage = async (req, res) => {
  let user;
  try {
    let limit;
    if (req.body.limit == 'week') {
      limit = 6;
    } else {
      limit = 29;
    }
    user = await db.user.findOne({
      where: { id: req.query.userId }
    });
    const [results, metadata] = await db.sequelize.query(` WITH date_series AS (
      SELECT generate_series(
        CURRENT_DATE - INTERVAL '${limit} days', 
        CURRENT_DATE, 
        '1 day'::interval
        )::date AS blog_date
        )
        SELECT 
            ds.blog_date,
            COALESCE(b."userId", '${req.query.userId}') AS "userId",
            COALESCE(COUNT(b."createdAt"), 0) AS blog_count
            FROM 
            date_series ds
        LEFT JOIN 
        blogs b
        ON 
        DATE(b."createdAt") = ds.blog_date 
        AND b."userId" = '${req.query.userId}'
        GROUP BY 
        ds.blog_date, b."userId"
        ORDER BY 
        ds.blog_date;
      `);
    return res.status(200).json(results);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getDailyUsage' },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error fetching daily usage data for user ${user?.username}`
      }
    );
    return res.status(500).json({ message: 'Error fetching daily usage data.' });
  }
};
export const usageController = {
  getUsage: getUsage,
  getDailyUsage: getDailyUsage,
  getUsageLog: getUsageLog
};
