import fs from "fs";
const tokenFilePath = "./accessToken.json";

export async function readToken() {
  try {
    const data = fs.readFileSync(tokenFilePath, "utf8");
    let token = JSON.parse(data);
    return token.access_token;
  } catch (err) {
    console.error("error reading token", err.message);
  }
}
export async function writeToken(newAccessToken) {
  try {
    fs.writeFileSync(
      tokenFilePath,
      JSON.stringify({ access_token: newAccessToken })
    );
  } catch (error) {
    console.log("error writing token", error.message);
  }
}
