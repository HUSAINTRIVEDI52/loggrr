import dotenv from 'dotenv';
dotenv.config();

export const zohoConfig = {
  clientId: process.env.ZOHO_CLIENT_ID,
  clientSecret: process.env.ZOHO_CLIENT_SECRET,
  redirectUri: process.env.ZOHO_REDIRECT_URI,
  refreshToken: process.env.ZOHO_REFRESH_TOKEN,
  tokenUrl: 'https://accounts.zoho.in/oauth/v2/token',
  apiBaseUrl: 'https://campaigns.zoho.in/api/v1.1'
};
