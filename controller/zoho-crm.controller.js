import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import Zoho from '../helpers/zoho.js';
import db from '../models/index.js';

const getAssigneeId = (category) => {
  switch (category) {
    case 'General Inquiry':
      return process.env.ZOHO_GENERAL_AGENT;
    case 'Technical Support':
      return process.env.ZOHO_TECHNICAL_AGENT;
    case 'Billing':
      return process.env.ZOHO_BILLING_AGENT;
    default:
      return process.env.ZOHO_OTHERS_AGENT;
  }
};

export const createTicket = async (req, res) => {
  let user;
  try {
    const { userId, subject, category, description } = req.body;

    /// get the zoho credentials from db
    const zohoCredentials = await db.zohoCreds.findOne();
    const { clientId, refreshToken, clientSecret, accessToken } = zohoCredentials;

    /// get the user details from db
    user = await db.user.findOne({ where: { id: userId } });
    /// split the username to first name and last name
    const userName = user.username.split(' ');
    const firstName = userName?.[0];
    const lastName = userName?.[1];
    const email = user.email;

    /// initialoize zoho to create ticket
    const zoho = new Zoho(clientId, refreshToken, clientSecret, accessToken);

    const payload = {
      subject: subject,
      description: description,
      firstName: firstName,
      lastName: lastName,
      email: email,
      departmentId: process.env.ZOHO_DEPARTMENT_ID,
      /// based on the category assign the ticket to the respective person
      assigneeId: process.env.ZOHO_ASSIGNEE_ID,
      category: category
    };

    zoho
      .createTicket(payload)
      .then((data) => {
        return res.status(200).json({ message: `Thank you for submitting the ticket` });
      })
      .catch(async (error) => {
        if (error.response) {
          await sendErrorToDiscord(
            {
              error: error.response.data,
              methodName: 'zoho.createTicket'
            },
            {
              id: userId,
              email: email,
              developerError: `Error creating ticket for user ${email}`
            }
          );
          return res.status(error.response.status).json({ error: error.response.data });
        } else {
          await sendErrorToDiscord(
            {
              error: error,
              methodName: 'zoho.createTicket'
            },
            {
              id: userId,
              email: email,
              developerError: `Error creating ticket for user ${email}`
            }
          );
          return res.status(500).json({ message: error.message });
        }
      });
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'createTicket'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: `Error creating ticket for user ${user?.email}`
      }
    );
    return res.status(500).json({ message: error.message });
  }
};
