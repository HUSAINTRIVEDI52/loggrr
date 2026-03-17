import axios from "axios";
import { sendErrorToDiscord } from "./discord-error-handler.js";

export const getUserLocation = async (ipAddress) => {
  try {
    // Handle localhost IP scenario
    if (ipAddress === "127.0.0.1" || ipAddress === "::1") {
      // Assign a default address or return null if not needed
      return {
        city: "Local",
        state: "GJ",
        country: "India",
        postal_code: "00000",
        line1: "Local",
      };
    }
    const response = await axios.get(`http://ip-api.com/json/${ipAddress}`);
    const data = response.data;
    return {
      city: data.city,
      state: data.region,
      country: data.country,
      postal_code: data.zip,
      line1: data.regionName,
    };
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: "getUserLocation",
      },
      {
        developerError: "Error in fetching user location",
      }
    );
    return null;
  }
};
