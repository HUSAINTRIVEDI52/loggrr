import axios from "axios";
import db from "../models/index.js";
import { sendErrorToDiscord } from "../middleware/discord-error-handler.js";

class Zoho {
  constructor(clientId, refreshToken, clientSecret, accessToken) {
    this.accessToken = accessToken;
    this.config = {
      client_id: clientId,
      refresh_token: refreshToken,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    };
  }

  // Arrow function binds 'this' automatically
  refreshToken = async () => {
    try {
      const { data } = await axios.post(
        "https://accounts.zoho.in/oauth/v2/token",
        {},
        { params: this.config }
      );

      /// after creating new token, update the token in db for future use
      await db.zohoCreds.update(
        { accessToken: `Zoho-oauthtoken ${data.access_token}` },
        { where: { id: 1 } }
      );

      this.accessToken = `Zoho-oauthtoken ${data.access_token}`;
      return true;
    } catch (e) {
      await sendErrorToDiscord(
        {
          error: e,
          methodName: "refreshToken",
        },
        {
          developerError: "Error in refreshing the token",
        }
      );
      return false;
    }
  };

  async createTicket(payload) {
    try {
      if (this.accessToken.length === 0) await this.refreshToken();

      const response = await axios.post(
        "https://desk.zoho.in/api/v1/tickets",
        {
          subject: payload.subject,
          description: payload.description,
          contact: {
            firstName: payload.firstName,
            lastName: payload.lastName,
            email: payload.email,
          },
          departmentId: payload.departmentId,
          assigneeId: payload.assigneeId,
          category: payload.category,
        },
        {
          headers: { Authorization: this.accessToken },
        }
      );
      return response.data;
    } catch (e) {
      if (e?.response?.status === 401) {
        const isTokenRetrieved = await this.refreshToken();
        if (isTokenRetrieved) {
          const response = await this.createTicket(payload);
          return response;
        }
      }
      throw e;
    }
  }
}

export default Zoho;
