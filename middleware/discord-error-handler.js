import axios from "axios";
import * as fs from "fs";
import FormData from "form-data";

// export const sendDiscordNotification = async (err) => {
//     try {
//         let discordMessage = `**Error:** ${err.message}\n**Stack:**\n\`\`\`${err.stack}\`\`\``;

//         // Ensure the message length does not exceed Discord's limit
//         if (discordMessage.length > 2000) {
//             discordMessage = discordMessage.substring(0, 1990) + "...```";
//         }

//         const DISCORD_WEBHOOK_URL =
//             "https://discord.com/api/webhooks/1219355960611442758/42vuoi3kM7umcpm2Kuq1paCAiv78yyKE3fS_KlSLSzU1EHCR8nPZJ2eDouhvfuTCj3Dt";

//         await axios.post(DISCORD_WEBHOOK_URL, {
//             content: discordMessage,

//         });

//     } catch (discordError) {
//         console.error("Failed to send error to Discord:", discordError);
//     }
// }

export const sendErrorToDiscord = async (exception, user) => {
  // Extract method name from the stack trace
  try {
    const methodName = exception?.methodName || "Unknown Method";
    const error = exception?.error || "Unknown Error";

    // Get version from package.json (if available)
    const packageJson = JSON.parse(fs.readFileSync("./package.json", "utf8"));
    const appVersion = packageJson.version || "unknown";

    const errorFilePath = `./error-${Date.now()}.txt`;

    // Prepare the error payload
    const payload = {
      username: "ErrorBot", // Customize bot name
      embeds: [
        {
          title: "🚨 Error Alert!",
          color: 16711680, // Red color
          fields: [
            /// if user is not null, then show the user details else show as common error
            user?.id
              ? {
                  name: "👤 User",
                  value: `ID: ${user?.id}\nUsername: ${user?.email}`,
                  inline: true,
                }
              : {
                  name: "👤 User",
                  value: `\`Unknown\``,
                  inline: true,
                },
            {
              name: "🛠️ Method",
              value: `\`${methodName}\``,
              inline: true,
            },
            {
              name: "📄 Error Message",
              value: `\`${error?.message}\``,
            },
            {
              name: "❗ Developer Error",
              value: `\`${user?.developerError}\``,
            },
            {
              name: "📝 Stack Trace",
              value: `\`\`\`${error.stack.slice(0, 1000)}\`\`\``, // Limit message length
            },
            {
              name: "📅 Timestamp",
              value: `<t:${Math.floor(Date.now() / 1000)}:F>`,
              inline: true,
            },
            {
              name: "🌎 Environment",
              value: `\`${process.env.NODE_ENV || "unknown"}\``,
              inline: true,
            },
            {
              name: "🔢 Version",
              value: `\`${appVersion}\``,
              inline: true,
            },
          ],
          footer: {
            text: "Error Monitoring System",
            icon_url: "https://cdn-icons-png.flaticon.com/512/4467/4467510.png",
          },
        },
      ],
    };

    /// send the full error as a file attachment only if it is not equal to {}
    const errorString = JSON.stringify(error);
    // Create form-data
    const form = new FormData();
    if (errorString !== "{}") {
      fs.writeFileSync(errorFilePath, JSON.stringify(error));
      // Read file as Buffer and append with filename
      form.append("file", fs.createReadStream(errorFilePath));
    }

    // Append the payload as a JSON string
    form.append("payload_json", JSON.stringify(payload));

    // Send the webhook

    await axios.post(process.env.DISCORD_WEBHOOK_URL, form, {
      headers: form.getHeaders(),
    });
    /// delete the file after sending
    fs.unlinkSync(errorFilePath);
  } catch (webhookError) {
    console.error("Failed to send error to Discord:", webhookError);
  }
};
