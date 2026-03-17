import axios from 'axios';
import { getAccessToken } from '../helpers/zohocampaigntokenManager.js';

export async function addCustomerToList(listKey, email) {
  try {
    const token = await getAccessToken();
    const params = new URLSearchParams();
    params.append('listkey', listKey); // your list key
    params.append('resfmt', 'JSON');
    params.append('emailids', email); // comma-separated if multiple
    const response = await axios.post(`https://campaigns.zoho.in/api/v1.1/addlistsubscribersinbulk`, params, {
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });
    console.log(response.data);

    return response.data;
  } catch (error) {
    console.error('❌ Error adding customer:', error.response?.data || error.message);
    throw error;
  }
}
export async function listSubscribe({ contactInfo }) {
  try {
    if (!contactInfo?.['Contact Email']) {
      throw new Error('listKey and Contact Email are required.');
    }

    const token = await getAccessToken();

    // Remove empty fields
    const filteredInfo = {};
    Object.keys(contactInfo).forEach((key) => {
      if (contactInfo[key] !== '' && contactInfo[key] !== null && contactInfo[key] !== undefined) {
        filteredInfo[key] = contactInfo[key];
      }
    });

    const params = new URLSearchParams();
    params.append('listkey', process.env.ZOHO_LIST_WELCOME);
    params.append('resfmt', 'JSON');
    params.append('contactinfo', JSON.stringify(filteredInfo));

    const response = await axios.post('https://campaigns.zoho.in/api/v1.1/json/listsubscribe', params, {
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    console.log('✅ Zoho response:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Error in listSubscribe:', error.response?.data || error.message);
    throw error;
  }
}
export async function assignTagToContact(tagName, contactEmail) {
  try {
    const token = await getAccessToken();

    const url = 'https://campaigns.zoho.in/api/v1.1/tag/associate';

    const response = await axios.get(url, {
      params: {
        tagName: tagName,
        lead_email: contactEmail,
        resfmt: 'JSON' // ensure response format
      },
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`
      }
    });

    console.log('Tag assigned successfully:', response.data);
    return response.data;
  } catch (error) {
    console.error('Error assigning tag:', error.response?.data || error.message);
    throw error;
  }
}
export async function removeTagFromContact(tagName, contactEmail) {
  try {
    const token = await getAccessToken();
    const url = 'https://campaigns.zoho.com/api/v1.1/tag/dissociate';

    const response = await axios.get(url, {
      params: {
        tagName: tagName,
        lead_email: contactEmail,
        resfmt: 'JSON'
      },
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`
      }
    });

    console.log('Tag removed successfully:', response.data);
    return response.data;
  } catch (error) {
    console.error('Error removing tag:', error.response?.data || error.message);
    throw error;
  }
}
