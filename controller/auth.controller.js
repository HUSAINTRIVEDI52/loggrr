'use strict';
import validator from 'validator';
import db from '../models/index.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
// import passport from 'passport';
import passport from '../middleware/passport.js';
import Stripe from 'stripe';
// import { sendEmail } from '../bloggeneration.js';
import { getUserLocation } from '../middleware/getUserLocation.js';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
// import { addContactToActiveCampaign, addTagToContact } from './campaign.controller.js';
import axios from 'axios';
import { config } from 'dotenv';
import geoip from 'geoip-lite';
import { addCustomerToList } from './zoho-campaign.controller.js';
// import { scheduleTaskForUser6hr } from '../helpers/scheduler.js';
config();

// storing leads in database

export const leadStore = async (req, res, next) => {
  const { identity, role, search, userId } = req.body;
  if (!identity) {
    return res.status(400).json({ error: 'Identity is required' });
  }
  if (!role) {
    return res.status(400).json({ error: 'Role is required' });
  }
  if (!search) {
    return res.status(400).json({ error: 'Search is required' });
  }
  if (!userId) {
    return res.status(400).json({ error: 'User Id is required' });
  }
  let user = await db.user.findOne({ where: { id: userId } });
  try {
    await db.lead.create({
      userId: user.id,
      identity,
      role,
      search
    });
    res.status(201).json({ message: 'Lead stored successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'leadStore'
      },
      {
        id: user.id,
        email: user?.email,
        developerError: 'Error storing lead'
      }
    );
    res.status(500).json({ error: 'Error storing lead' });
  }
};

// Separate function to check for duplicate user
export const checkDuplicateUser = async (email) => {
  let existingUser;
  try {
    existingUser = await db.user.findOne({
      where: { email: email.trim() }
    });

    return !!existingUser; // Return true if a duplicate user is found, false otherwise
  } catch (err) {
    return { error: 'An error occurred while checking for duplicate user' };
  }
};
// Separate function to validate user input
export const validateUserInput = (username, email, password) => {
  let error;

  // Validate and trim username
  if (!username || typeof username !== 'string' || validator.isEmpty(username.trim())) {
    error = 'Username is required and must be a non-empty string.';
  }

  // Validate and trim email
  else if (!email || typeof email !== 'string' || validator.isEmpty(email.trim()) || !validator.isEmail(email.trim())) {
    error = 'A valid email is required.';
  }

  // Validate and trim password
  else if (!password || typeof password !== 'string' || validator.isEmpty(password.trim())) {
    error = 'Password is required and must be a non-empty string.';
  }

  // Validate strong password
  else {
    const passwordOptions = {
      minLength: 8,
      minLowercase: 1,
      minUppercase: 1,
      minNumbers: 1,
      minSymbols: 1
    };
    if (!validator.isStrongPassword(password.trim(), passwordOptions)) {
      error = 'Password must include at least 8 characters, 1 lowercase, 1 uppercase, 1 number, and 1 symbol.';
    }
  }

  return error;
};

// for registering user
export const registerUser = async (req, res, next) => {
  const { username, email, password } = req.body;
  const error = validateUserInput(username, email, password);
  if (error) {
    await sendErrorToDiscord(
      {
        error: { message: error },
        methodName: 'validateUserInput'
      },
      {
        email: email,
        developerError: 'Error validating user input'
      }
    );
    return res.status(400).json({ error });
  }
  try {
    const duplicate = await checkDuplicateUser(email);
    if (duplicate) {
      await sendErrorToDiscord(
        {
          error: { message: 'User with this email already exists.' },
          methodName: 'checkDuplicateUser'
        },
        {
          email: email,
          developerError: 'Error checking for duplicate user'
        }
      );
      return res.status(400).json({ error: 'User with this email already exists.' });
    }
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'checkDuplicateUser'
      },
      {
        email: email,
        developerError: 'Error checking for duplicate user'
      }
    );
    return res.status(500).json({ error: 'An error occurred while registering user' });
  }

  try {
    // Hash the password
    const hashedPassword = await bcrypt.hash(password.trim(), 10);
    // Also generate a token while registering user
    const token = jwt.sign({ email: email }, process.env.JWT_SECRET_KEY);

    // If no existing user is found, proceed with creating the new user
    const newUser = await db.user.create({
      username: username.trim(),
      email: email.trim(),
      password: hashedPassword // Assuming you have already hashed the password
    });

    // Exclude password from the user object
    const userResponse = {
      id: newUser.id,
      username: newUser.username,
      email: newUser.email
      // Add other fields as needed
    };

    return res.status(201).json({
      message: 'User created successfully',
      user: userResponse,
      token: token
    });
  } catch (err) {
    // Handle any errors that occur during the database query
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'registerUser'
      },
      {
        email: email,
        developerError: 'Error creating user'
      }
    );
    return res.status(500).json({ error: 'An error occurred while creating user. ' });
  }
};

// for login user
export const loginUser = async (req, res, next) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Please provide both email and password' });
  }
  let user;
  try {
    user = await db.user.findOne({
      where: { email: email.trim() }
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const isValid = await bcrypt.compare(password.trim(), user.password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Generate a JWT token for the user
    const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET_KEY);

    // Return the JWT token to the user
    res.status(200).json({
      message: 'logged in successfully',
      token: token,
      userId: user.dataValues.id
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'loginUser'
      },
      {
        id: user?.id,
        email: email,
        developerError: 'Error logging in user'
      }
    );

    return res.status(500).json({ error: 'An error occurred while logging in user' });
  }
};

// for google login

export const googleLogin = async (req, res, next) => {
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account'
  })(req, res, next);
};

export const googleCallback = async (req, res, next) => {
  passport.authenticate('google', {
    failureRedirect: `${process.env.FRONTEND_URL}/login`
  })(req, res, next);
};

export const googleLoginCallback = async (req, res) => {
  if (!req.user) {
    return res.redirect(`${process.env.FRONTEND_URL}/login?error=authentication_failed`);
  }

  const isNewUser = req.authInfo?.isNewUser;

  // Generate a JWT token for the user
  const token = jwt.sign({ userId: req.user.id, email: req.user.email }, process.env.JWT_SECRET_KEY);

  try {
    const isNewUser = req.authInfo?.isNewUser;
    
    // ATOMIC SETUP: Check if user needs setup (New OR Missing Data)
    // We check every time to self-heal "Ghost Users"
    const currentUser = await db.user.findOne({ where: { id: req.user.id } });
    const hasUsage = await db.user_usages.findOne({ where: { userId: req.user.id } });
    
    const needsSetup = !currentUser.customerId || !currentUser.planId || !hasUsage;

    if (isNewUser || needsSetup) {
       console.log(`[Auth] User ${req.user.email} needs setup (New: ${isNewUser}, MissingData: ${needsSetup})`);
       try {
         await setupNewUser(currentUser, req);
       } catch (setupError) {
         console.error('[Auth] Critical Setup Failure:', setupError);
         return res.redirect(`${process.env.FRONTEND_URL}/login?error=setup_failed`);
       }
    }

    res.redirect(`${process.env.FRONTEND_URL}/auth-callback?token=${token}&userId=${req.user.id}`);
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'googleLoginCallback'
      },
      {
        id: req.user.id,
        email: req.user.email,
        developerError: 'Error logging in user'
      }
    );
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getUser = async (req, res) => {
  let user;
  try {
    user = await db.user.findOne({ where: { id: req.query.userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const userDetail = {
      name: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      photo: user.profilePhoto,
      planId: user?.planId,
      model: user.model,
      language: user.language,
      isNew: user.isNew,
      mobileNumber: user.mobileNumber,
      isMobileVerified: user.isMobileVerified
    };
    res.status(200).json(userDetail);
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'getUser'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error getting user details'
      }
    );

    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const updateUser = async (req, res) => {
  const { name, firstName, lastName, mobileNumber } = req.body;
  const file = req.file;
  let user;
  try {
    // Find the user
    user = await db.user.findOne({ where: { id: req.query.userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Update user details
    if (name) user.username = name;
    if (firstName) user.firstName = firstName;
    if (lastName) user.lastName = lastName;

    if (file) {
      user.profilePhoto = file.path; // Save the file path to the user's profilePhoto field
    }
    if (mobileNumber) user.mobileNumber = mobileNumber;
    await user.save();

    return res.status(200).json({ message: 'User updated successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'updateUser'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error updating user'
      }
    );
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

//This is for changeing password in db
export const changePassword = async (req, res) => {
  let user;
  try {
    const { userId, password, newPassword } = req.body;

    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(400).json({ error: 'Invalid password' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await db.user.update({ password: hashedPassword }, { where: { id: userId } });

    return res.status(200).json({ message: 'Password changed successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'changePassword'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error changing password'
      }
    );
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const outlookLogin = (req, res, next) => {
  passport.authenticate('microsoft', { scope: ['openid', 'profile', 'email'] })(req, res, next);
};

export const outlookCallback = (req, res, next) => {
  passport.authenticate('microsoft', {
    failureRedirect: `${process.env.FRONTEND_URL}/login`
  })(req, res, next);
};

export const outlookLoginCallback = async (req, res) => {
  if (!req.user) {
    return res.redirect(`${process.env.FRONTEND_URL}/login?error=authentication_failed`);
  }
  const token = jwt.sign({ userId: req.user.id, email: req.user.email }, process.env.JWT_SECRET_KEY);

  res.redirect(`${process.env.FRONTEND_URL}/auth-callback?token=${token}&userId=${req.user.id}`);
};

// async function addContactToActiveCampaign() {
//   const API_URL = 'https://creolestudios79048.activehosted.com/api/3/contacts';
//   const API_KEY = process.env.ACTIVE_CAMPAIGN_KEY; // Keep this secure! Use environment variables.

//   try {
//     const TAGS_URL = 'https://creolestudios79048.activehosted.com/api/3/tags';

//     axios
//       .get(TAGS_URL, {
//         headers: {
//           'Api-Token': API_KEY
//         }
//       })
//       .then((response) => {
//         console.log(response.data.tags);
//       })
//       .catch((error) => {
//         console.error('Error fetching tags:', error.response.data);
//       });
//     // const response = await axios.post(
//     //   API_URL,
//     //   {
//     //     contact: {
//     //       email: 'mittttt.17shah@gmail.com',
//     //       firstName: 'user.firstName',
//     //       lastName: 'user.lastName',
//     //       phone: '' // Optional
//     //       // Add any other custom fields here
//     //     }
//     //   },
//     //   {
//     //     headers: {
//     //       'Api-Token': API_KEY,
//     //       'Content-Type': 'application/json'
//     //     }
//     //   }
//     // );
//     const TAG_URL = 'https://creolestudios79048.activehosted.com/api/3/contactTags';
//     await axios.post(
//       TAG_URL,
//       {
//         contactTag: {
//           contact: 9,
//           tag: '2'
//         }
//       },
//       {
//         headers: {
//           'Api-Token': API_KEY,
//           'Content-Type': 'application/json'
//         }
//       }
//     );
//     // const CONTACT_TAGS_URL = 'https://creolestudios79048.activehosted.com/api/3/contactTags?contact=9';

//     // const responses = await axios.get(CONTACT_TAGS_URL, {
//     //   headers: {
//     //     'Api-Token': API_KEY
//     //   }
//     // });
//     // if (responses.data.contactTags && responses.data.contactTags.length > 0) {
//     //   const contactTagId = responses.data.contactTags[0].id; // Or loop through if there are multiple

//     //   // Step 3: Delete the specific contactTag by ID
//     //   const DELETE_TAG_URL = `https://creolestudios79048.activehosted.com/api/3/contactTags/${contactTagId}`;

//     //   await axios.delete(DELETE_TAG_URL, {
//     //     headers: {
//     //       'Api-Token': API_KEY
//     //     }
//     //   });

//     //   console.log(`Successfully deleted contactTag with ID: ${contactTagId}`);
//     // } else {
//     //   console.log('No tags found for this contact.');
//     // }

//     // console.log(responses.data);
//   } catch (error) {
//     console.error('Failed to add contact:', error.response?.data);
//   }
// }
// Separate atomic function for new user setup
async function setupNewUser(user, req, retryCount = 0) {
  const MAX_RETRIES = 3;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  
  // Start a database transaction
  const transaction = await db.sequelize.transaction();
  
  try {
    // 1. Get IP/Location
    const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.connection.remoteAddress;
    const geo = geoip.lookup(ip);

    console.log('Setting up new user:', user.email);
    console.log('User IP:', ip);
    console.log('Location:', geo?.city, geo?.country);

    // 2. Create Stripe Customer
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.username,
      metadata: {
        userId: user.id,
        signupDate: new Date().toISOString()
      }
    });

    if (!customer || !customer.id) {
      throw new Error('Failed to create Stripe customer');
    }

    // 3. Get Free Plan
    const freePlan = await db.plans.findOne({
      where: { name: 'Free' },
      transaction
    });

    if (!freePlan) {
      throw new Error('Free plan not found in database');
    }

    // 4. Create Subscription
    const subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: freePlan.priceID }],
      metadata: {
        userId: user.id,
        planName: 'Free'
      }
    });

    if (!subscription || !subscription.id) {
      throw new Error('Failed to create Stripe subscription');
    }

    // 5. Update User with ALL required fields
    await db.user.update(
      {
        customerId: customer.id,
        subscriptionId: subscription.id,
        planId: freePlan.id,
        planName: 'Free',
        ipAddress: ip,
        country: geo?.country || 'Unknown'
      },
      { 
        where: { id: user.id },
        transaction 
      }
    );

    // 6. Create Usage Record
    await db.user_usages.create(
      {
        userId: user.id,
        blogCreated: 0,
        blogLimit: freePlan.blogLimit || 1,
        plagarismChecked: 0,
        plagarismCheckLimit: freePlan.plagarismLimit || 0
      },
      { transaction }
    );

    // 7. Add to Zoho (non-critical, outside transaction)
    // We do this AFTER transaction commits
    await transaction.commit();
    
    // Non-blocking email list addition
    addCustomerToList(process.env.ZOHO_LIST_WELCOME, user.email).catch(err => {
      console.error('Zoho list addition failed (non-critical):', err);
    });

    console.log(`✓ Successfully set up new user: ${user.email}`);
    
  } catch (error) {
    // Rollback transaction on any error
    await transaction.rollback();
    
    console.error(`Setup failed for ${user.email}:`, error.message);
    
    // Retry logic for transient failures
    if (retryCount < MAX_RETRIES) {
      console.log(`Retrying setup (attempt ${retryCount + 1}/${MAX_RETRIES})...`);
      await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1))); // Exponential backoff
      return setupNewUser(user, req, retryCount + 1);
    }
    
    // If all retries fail, clean up partial Stripe data
    await cleanupFailedSetup(user.id, user.customerId, user.subscriptionId);
    
    throw new Error(`Failed to set up new user after ${MAX_RETRIES} attempts: ${error.message}`);
  }
}

// Get user's feature access based on their plan
export const getUserFeatureAccess = async (req, res) => {
  let user;
  try {
    const userId = req.query.userId || req.userId;
    
    user = await db.user.findOne({ where: { id: userId } });
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get user's plan details - Handle potentially inconsistent planId (ID vs PriceID)
    let plan;
    if (user.planId) {
        // Assume user.planId is the PK (integer)
        plan = await db.plans.findOne({ where: { id: user.planId } });
    }
    
    // If not found by PK, try finding by priceID
    if (!plan && user.planId) {
       plan = await db.plans.findOne({ where: { priceID: user.planId } });
    }
    
    if (!plan) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    // Determine if user can use reference data features
    const fileLimit = plan.fileCount || 0;
    const linkLimit = plan.linkCount || 0;
    const canUseReferenceData = fileLimit > 0 || linkLimit > 0;

    res.status(200).json({
      canUseReferenceData,
      fileLimit,
      linkLimit,
      planName: plan.name,
      planId: plan.id
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: 'getUserFeatureAccess'
      },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error getting user feature access'
      }
    );

    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Cleanup function for failed setups
async function cleanupFailedSetup(userId, customerId, subscriptionId) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  
  try {
    // Cancel subscription if created
    if (subscriptionId) {
      await stripe.subscriptions.cancel(subscriptionId);
    }
    
    // Delete customer if created
    if (customerId) {
      await stripe.customers.del(customerId);
    }
    
    // Delete the user from database (they can retry signup)
    await db.user.destroy({ where: { id: userId } });
    
    console.log(`Cleaned up failed setup for user ${userId}`);
  } catch (cleanupError) {
    console.error('Cleanup failed:', cleanupError);
    await sendErrorToDiscord(
      {
        error: cleanupError,
        methodName: 'cleanupFailedSetup'
      },
      {
        id: userId,
        developerError: 'Failed to cleanup partial user data'
      }
    );
  }
}


export const authcontroller = {
  leadStore: leadStore,
  registerUser: registerUser,
  loginUser: loginUser,
  googleLogin: googleLogin,
  googleCallback: googleCallback,
  googleLoginCallback: googleLoginCallback,
  getUser: getUser,
  updateUser: updateUser,
  changePassword: changePassword,
  getUserFeatureAccess: getUserFeatureAccess,
  outlookLogin,
  outlookCallback,
  outlookLoginCallback
};
