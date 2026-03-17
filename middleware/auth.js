import jwt from 'jsonwebtoken';
import db from '../models/index.js';
import { listSubscribe } from '../controller/zoho-campaign.controller.js';
// import { removeTagFromContact } from '../controller/campaign.controller.js';

const authenticate = async (req, res, next) => {
  // Check if the Authorization header is present
  const authHeader = req.headers['authorization'];

  if (!authHeader) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Extract the JWT token from the Authorization header
  const token = authHeader.split(' ')[1];

  try {
    // Verify the JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);

    // Add the user ID to the request object
    req.userId = decoded.userId;

    const user = await db.user.findByPk(req.userId);
    await user.update({
      lastActiveAt: new Date()
    });
    const currentDate = new Date();
    const formattedDate = currentDate.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric'
    });

    // Calculate dates for 3 days and 7 days from now
    const threeDaysLater = new Date(currentDate);
    threeDaysLater.setDate(currentDate.getDate() + 3);
    const formattedThreeDays = threeDaysLater.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric'
    });

    const sevenDaysLater = new Date(currentDate);
    sevenDaysLater.setDate(currentDate.getDate() + 7);
    const formattedSevenDays = sevenDaysLater.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric'
    });

    await listSubscribe({
      contactInfo: {
        'Contact Email': user.email,
        'First Name': user.username,
        'Last Active At': formattedDate,
        'Last Active At 3': formattedThreeDays,
        'Last Active At 7': formattedSevenDays
      }
    });

    // Call the next middleware function
    next();
  } catch (error) {
    // If the token is invalid, return 401 error
    return res.status(401).json({ error: error.message });
  }
};

export default authenticate;
