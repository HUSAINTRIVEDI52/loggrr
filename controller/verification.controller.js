import { config } from "dotenv";
import sendgridMail from "@sendgrid/mail";
import jwt from "jsonwebtoken";
import db from "../models/index.js";
// import twilio from "twilio";

config();

sendgridMail.setApiKey(process.env.SENDGRID_API_KEY);

// // Initialize Twilio conditionally (disabled - no production Twilio account)
// const twilioAccountSid = process.env.TWILIO_ACCOUNT_SID;
// const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
// const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

// let twilioClient;
// if (twilioAccountSid && twilioAuthToken) {
//     try {
//         twilioClient = twilio(twilioAccountSid, twilioAuthToken);
//     } catch (e) {
//         console.error("Twilio initialization failed:", e.message);
//     }
// }

const formatPhoneNumber = (number) => {
    if (!number) return number;
    // Remove all non-digit characters except for a leading +
    const cleaned = number.replace(/(?!^\+)\D/g, '');
    // If it doesn't start with +, add it
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
};

export const sendVerificationEmail = async (req, res) => {
  try {
    const { userId, newEmail } = req.body;
    const user = await db.user.findByPk(userId);
    if (!user) {
      return res.status(400).json({ error: "User not found" });
    }

    const payload = { userId, newEmail };
    const secret = process.env.JWT_SECRET_KEY;
    const token = jwt.sign(payload, secret, { expiresIn: "1h" });
    const verificationLink = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;

    await sendVerificationEmailMessage(newEmail, verificationLink);
    res.status(200).json({ message: "Verification email sent" });
  } catch (error) {
    console.error("Error sending verification email:", error.message);
    res.status(500).json({ error: "Error sending verification email" });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.query;
    const decodedToken = jwt.verify(token, process.env.JWT_SECRET_KEY);
    
    if (!decodedToken || typeof decodedToken === 'string') {
      return res.status(400).json({ error: "Invalid token structure" });
    }
    
    const { userId, newEmail } = decodedToken;
    await db.user.update({ email: newEmail }, { where: { id: userId } });
    res.status(200).json({ message: "Email verified and updated" });
  } catch (error) {
    console.error("Error verifying email:", error);
    res.status(400).json({ error: "Invalid token or expired" });
  }
};

// export const sendMobileOTP = async (req, res) => {
//   try {
//     const { mobileNumber } = req.body;
//     if (!mobileNumber) {
//       return res.status(400).json({ error: "Mobile number is required" });
//     }

//     const formattedNumber = formatPhoneNumber(mobileNumber);
//     const otp = Math.floor(1000 + Math.random() * 9000).toString();
//     const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

//     const existingOtp = await db.otp.findOne({ where: { mobileNumber } });
//     if (existingOtp) {
//       await existingOtp.update({ otp, expiresAt });
//     } else {
//       await db.otp.create({ mobileNumber, otp, expiresAt });
//     }

//     if (twilioClient && twilioPhoneNumber) {
//         try {
//             await twilioClient.messages.create({
//                 body: `Your Bloggr.ai verification code is: ${otp}`,
//                 from: twilioPhoneNumber,
//                 to: formattedNumber
//             });
//             console.log(`[Twilio] OTP ${otp} sent`);
//         } catch (twilioErr) {
//             console.error("Twilio send failed, falling back to mock:", twilioErr.message);
//             if (twilioErr.message.includes("Invalid 'To' Phone Number")) {
//                 console.log("TIP: Ensure you include the COUNTRY CODE (e.g. +91 for India) in the mobile number.");
//             }
//             console.log(`[MOCK OTP] SMS to ${mobileNumber}: Your Bloggr.ai verification code is: ${otp}`);
//         }
//     } else {
//         console.log(`[MOCK OTP] SMS to ${mobileNumber}: Your Bloggr.ai verification code is: ${otp}`);
//     }

//     res.status(200).json({ message: "OTP sent successfully" });
//   } catch (error) {
//     console.error("Error sending mobile OTP:", error.message);
//     res.status(500).json({ error: "Error sending mobile OTP" });
//   }
// };

// New: Save mobile number directly without OTP verification
export const saveMobileNumber = async (req, res) => {
  try {
    const { mobileNumber, firstName, lastName } = req.body;
    const userId = req.userId;

    if (!mobileNumber) {
      return res.status(400).json({ error: "Mobile number is required" });
    }
    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    await db.user.update(
      {
        mobileNumber,
        isMobileVerified: true,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        username: firstName && lastName ? `${firstName} ${lastName}` : (firstName || lastName || undefined)
      },
      { where: { id: userId } }
    );

    res.status(200).json({ message: "Mobile number saved successfully" });
  } catch (error) {
    console.error("Error saving mobile number:", error.message);
    res.status(500).json({ error: "Error saving mobile number" });
  }
};

// export const verifyMobileOTP = async (req, res) => {
//   try {
//     const { mobileNumber, otp, firstName, lastName } = req.body;
//     const userId = req.userId;

//     if (!mobileNumber || !otp || !userId) {
//       return res.status(400).json({ error: "Mobile number, OTP, and userId are required" });
//     }

//     const otpRecord = await db.otp.findOne({ where: { mobileNumber, otp } });

//     if (!otpRecord) {
//       return res.status(400).json({ error: "Invalid OTP or mobile number" });
//     }

//     if (new Date() > otpRecord.expiresAt) {
//       return res.status(400).json({ error: "OTP expired" });
//     }

//     await db.user.update(
//       { 
//         mobileNumber, 
//         isMobileVerified: true,
//         firstName: firstName || undefined,
//         lastName: lastName || undefined,
//         username: firstName && lastName ? `${firstName} ${lastName}` : (firstName || lastName || undefined)
//       },
//       { where: { id: userId } }
//     );

//     await otpRecord.destroy();
//     res.status(200).json({ message: "Mobile number verified successfully" });
//   } catch (error) {
//     console.error("Error verifying mobile OTP:", error);
//     res.status(500).json({ error: "Internal server error" });
//   }
// };

export const verificationController = {
  sendVerificationEmail,
  verifyEmail,
  // sendMobileOTP,
  // verifyMobileOTP,
  saveMobileNumber
};

export async function sendVerificationEmailMessage(email, verificationLink) {
  try {
    const msg = {
      to: email,
      from: process.env.SENDGRID_FROM_EMAIL,
      subject: "Email Verification",
      html: `<p>Please click on the following button to verify your email:</p>
               <p><a href="${verificationLink}" style="display: inline-block; padding: 10px 20px; background-color: #ff7c02; color: #fff; text-decoration: none; border-radius: 4px;"><span style="font-weight: bold; color: #fff;">Verify Email</span></a></p>`,
    };
    await sendgridMail.send(msg);
  } catch (error) {
    console.error("Error sending verification email:", error.message);
    throw error;
  }
}

