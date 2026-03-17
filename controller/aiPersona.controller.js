import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';

export const getAiPersona = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({
      where: { id: userId }
    });
    let result = await db.ai_persona.findAll({
      where: {
        userId: user?.id,
        deletedAt: { [db.Sequelize.Op.eq]: null }
      },
      order: [['createdAt', 'DESC']]
    });
    return res.status(200).json(result);
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'getAiPersona'
      },
      {
        id: userId,
        email: user?.email,
        developerError: 'An error occurred while fetching the AI persona'
      }
    );
    return res.status(500).json({ message: 'An error occurred while fetching the AI persona' });
  }
};
export const storeAiPersona = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({
      where: { id: userId }
    });
    let result = await db.ai_persona.create({
      userId: user?.id,
      name: req.body.name,
      aiPersona: req.body.content
    });
    return res.status(200).json({ message: 'Brand voice added successfully' });
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'storeAiPersona'
      },
      {
        id: userId,
        email: user?.email,
        developerError: 'An error occurred while storing the AI persona'
      }
    );
    return res.status(500).json({ message: 'An error occurred while storing the AI persona' });
  }
};
export const deleteAiPersona = async (req, res) => {
  try {
    const deletedCount = await db.ai_persona.update({ deletedAt: new Date() }, { where: { id: req.query.id } });

    if (deletedCount === 0) {
      return res.status(404).json({ message: 'Entity not found' });
    }

    return res.status(200).json({ message: 'Entity deleted successfully' });
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'deleteAiPersona'
      },
      {
        id: '',
        email: '',
        developerError: 'An error occurred while deleting the entity'
      }
    );
    return res.status(500).json({ message: 'An error occurred while deleting the entity' });
  }
};
export const updateAiPersona = async (req, res) => {
  try {
    let result = await db.ai_persona.update(
      {
        userId: req.query.userId,
        name: req.body.name,
        aiPersona: req.body.content
      },
      { where: { id: req.body.id } }
    );
    return res.status(200).json({ message: 'Brand voice added successfully' });
  } catch (err) {
    console.log(err.message);
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'updateAiPersona'
      },
      {
        id: '',
        email: '',
        developerError: 'An error occurred while updating the AI persona'
      }
    );
    return res.status(500).json({ message: 'An error occurred while updating the AI persona' });
  }
};
export const getOneAiPersona = async (req, res) => {
  let userId, user, guideId;
  try {
    userId = req.query.userId;
    guideId = req.query.guideId;
    user = await db.user.findOne({
      where: { id: userId }
    });
    let result = await db.ai_persona.findOne({
      where: {
        id: guideId,
        deletedAt: { [db.Sequelize.Op.eq]: null }
      },
      order: [['createdAt', 'DESC']]
    });
    return res.status(200).json(result);
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'getAiPersona'
      },
      {
        id: userId,
        email: user?.email,
        developerError: 'An error occurred while fetching the AI persona'
      }
    );
    return res.status(500).json({ message: 'An error occurred while fetching the AI persona' });
  }
};
