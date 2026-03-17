import axios from 'axios';
import db from '../models/index.js';
import { config } from 'dotenv';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import slugify from 'slugify';
config();

const API_KEY = process.env.ACTIVE_CAMPAIGN_KEY;
const ACTIVE_CAMPAIGN_URL = process.env.ACTIVE_CAMPAIGN_URL;
export const addContactToActiveCampaign = async (user) => {
  const API_URL = `${ACTIVE_CAMPAIGN_URL}/api/3/contact/sync`;

  try {
    const response = await axios.post(
      API_URL,
      {
        contact: {
          email: user.email,
          firstName: user.username,
          // lastName: username,
          phone: '', // Optional
          // Add any other custom fields here
          fieldValues: [{ field: 1, value: user.lastActiveAt }]
        }
      },
      {
        headers: {
          'Api-Token': API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(response.data);

    await db.user.update(
      {
        contactId: response.data.contact.id
      },
      { where: { id: user.id } }
    );
    return response.data;
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'addContactToActiveCampaign'
      },
      {
        id: user.id,
        email: user?.email,
        developerError: 'An error occurred while adding contact to campaign'
      }
    );
  }
};
export const addTagToContact = async (tag, contactId) => {
  try {
    const TAG_URL = `${ACTIVE_CAMPAIGN_URL}/api/3/contactTags`;
    const result = await axios.post(
      TAG_URL,
      {
        contactTag: {
          contact: contactId,
          tag: tag.tagId
        }
      },
      {
        headers: {
          'Api-Token': API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );
    return result;
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'addTagToContact'
      },
      {
        id: '',
        email: '',
        developerError: 'An error occurred while adding tag to contact Active campaign'
      }
    );
  }
};
export const removeTagFromContact = async (contactId, tagId) => {
  let result = await db.campaign.findOne({
    where: {
      contactId: contactId,
      tagId: tagId,
      deletedAt: { [db.Sequelize.Op.eq]: null }
    },
    order: [['createdAt', 'DESC']]
  });

  try {
    if (result) {
      const DELETE_TAG_URL = `${ACTIVE_CAMPAIGN_URL}/api/3/contactTags/${result.dataValues.contactTagId}`;
      await axios.delete(DELETE_TAG_URL, {
        headers: {
          'Api-Token': API_KEY
        }
      });
      await db.campaign.update({ deletedAt: new Date() }, { where: { id: result.dataValues.id } });
    }
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'removeTagFromContact'
      },
      {
        id: '',
        email: '',
        developerError: 'An error occurred while removing tag to contact Active campaign'
      }
    );
  }
};
export const getAllTags = async () => {
  const TAGS_URL = `${ACTIVE_CAMPAIGN_URL}/api/3/tags`;

  try {
    const response = await axios.get(TAGS_URL, {
      headers: {
        'Api-Token': API_KEY
      }
    });

    const tagsArray = response?.data?.tags || [];

    if (!tagsArray.length) {
      console.log('No tags found in response.');
      return;
    }

    for (const tagData of tagsArray) {
      const existingTag = await db.tag.findOne({ where: { tagId: tagData.id } });

      if (!existingTag) {
        const slug = generateSlug(tagData.tag);
        await db.tag.create({
          tagId: tagData.id,
          name: tagData.tag,
          slug: slug,
          subscriber_count: parseInt(tagData.subscriber_count, 10)
        });
      }
    }
  } catch (error) {
    console.error('Error fetching tags:', error?.response?.data || error.message);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'getAllTags'
      },
      {
        id: '',
        email: '',
        developerError: 'An error occurred while getting all tags'
      }
    );
  }
};
const generateSlug = (name) => {
  return slugify(name, { lower: true, strict: true });
};
export const syncContactToActiveCampaign = async (user, fields) => {
  const API_URL = `${ACTIVE_CAMPAIGN_URL}/api/3/contact/sync`;

  try {
    const response = await axios.post(
      API_URL,
      {
        contact: {
          email: user.email,
          fieldValues: fields
        }
      },
      {
        headers: {
          'Api-Token': API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );
    return response.data;
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'syncContactToActiveCampaign'
      },
      {
        id: user.id,
        email: user?.email,
        developerError: 'An error occurred while adding contact to campaign'
      }
    );
  }
};
