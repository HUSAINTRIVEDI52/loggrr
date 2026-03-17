import axios from 'axios';
import { zohoConfig } from '../config/zohoConfig.js';

let accessToken = null;

export async function getAccessToken() {
  if (accessToken) return accessToken;

  const url = `${zohoConfig.tokenUrl}?refresh_token=${zohoConfig.refreshToken}&client_id=${zohoConfig.clientId}&client_secret=${zohoConfig.clientSecret}&grant_type=refresh_token`;

  const response = await axios.post(url);
  accessToken = response.data.access_token;

  // reset after expiry (3600s)
  setTimeout(() => (accessToken = null), (response.data.expires_in - 60) * 1000);

  return accessToken;
}
