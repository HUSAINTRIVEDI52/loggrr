import axios from 'axios';
import db from '../models/index.js';
import { config } from 'dotenv';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
config();

export const plagarism = async (req, res) => {
  const content = req.body.content;
  let user;

  try {
    //This will check plagarisedCount
    const plagarisedCount = await db.blog.findOne({
      where: { id: req.query.blogId }
    });
    if (!plagarisedCount) {
      return res.status(400).json({ error: 'Blog not found' });
    }
    user = await db.user.findOne({
      where: { id: plagarisedCount.dataValues.userId }
    });

    let url = `https://www.copyscape.com/api/?u=${process.env.PLAGARISM_USERNAME}&k=${process.env.PLAGARISM_KEY}&o=csearch&e=UTF-8&f=json&c=10&l=2.50`;
    const result = await axios.post(url, content);
    let details = {
      allwordsmatched: result.data.allwordsmatched,
      allpercentmatched: result.data.allpercentmatched,
      alltextmatched: result.data.alltextmatched,
      allviewurl: result.data.allviewurl
    };
    console.log(result)

    // Increment plagarisedCount by 1
    plagarisedCount.plagarisedCount++;
    await plagarisedCount.save();
    let blogUsage = await db.user_usages.findOne({
      where: { userId: plagarisedCount.dataValues.userId }
    });
    await blogUsage.update({
      plagarismChecked: blogUsage.dataValues.plagarismChecked + 1
    });
    db.logs.create({
      userId: plagarisedCount.dataValues.userId,
      message: '1 Plagiarism checked count is used',
      event: ['PLAGIARISM_CHECK_USED'],
      count: -1,
      totalCount: blogUsage.dataValues.plagarismCheckLimit - blogUsage.dataValues.plagarismChecked
    });

    res.status(200).json({ details: details });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'plagarism'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error checking plagarism for blog ${req.query.blogId}`
      }
    );
    res.status(400).json({ error: 'Error checking plagarism' });
  }
};

export const plagarismController = {
  plagarism: plagarism
};
function logError(title, error) {
  console.error('----------ERROR----------');
  console.error(`${title}:`);
  console.error('HTTP Status:', error.response?.status);
  console.error('Status Text:', error.response?.statusText);
  console.error('Error Data:', JSON.stringify(error.response?.data, null, 2));
  console.error('-------------------------');
}

function logSuccess(title, result) {
  console.log('----------SUCCESS----------');
  console.log(`${title}`);
  if (result) {
    console.log(`result:`);
    console.log(result);
  }
  console.log('-------------------------');
}
