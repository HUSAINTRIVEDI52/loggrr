import { sendErrorToDiscord } from "../middleware/discord-error-handler.js";
import db from "../models/index.js";
import { config } from "dotenv";

const updateUserField = async (req, res, field, fieldName) => {
  let user;
  try {
    user = await db.user.findOne({ where: { id: req.query.userId } });
    await db.user.update(
      { [field]: req.body[field] },
      { where: { id: req.query.userId } }
    );
    return res
      .status(200)
      .json({ message: `${fieldName} updated successfully` });
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: `store${fieldName}`,
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error storing ${fieldName.toLowerCase()}`,
      }
    );
    return res.status(400).json({ message: `Error adding ${fieldName}` });
  }
};

export const languageStore = (req, res) =>
  updateUserField(req, res, "language", "Language");
export const modelStore = (req, res) =>
  updateUserField(req, res, "model", "Model");
