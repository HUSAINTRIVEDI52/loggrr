import axios from 'axios';
import db from '../models/index.js';
import { config } from 'dotenv';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
config();

export const updateUser = async (req, res) => {
  const { userId } = req.query; // Assuming you're passing user id in the route param
  const updateData = req.body; // Partial update data sent from frontend

  try {
    // Optional: validate input fields here if necessary
    const user = await db.user.findByPk(userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Update only fields present in updateData
    await user.update(updateData);

    res.status(200).json({
      message: 'User updated successfully',
      user
    });
  } catch (error) {
    console.error('Error updating user:', error);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'updateUser'
      },
      {
        id: userId,
        email: '',
        developerError: 'An error occurred while Updating user details'
      }
    );
    res.status(500).json({ message: 'Internal server error' });
  }
};
