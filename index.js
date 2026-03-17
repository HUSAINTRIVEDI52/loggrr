const port = process.env.PORT;
import express from 'express';
import multer from 'multer';
import * as https from 'https';
import * as http from 'http';
//Hii
import fs, { link } from 'fs';
import Stripe from 'stripe';

import jwt from 'jsonwebtoken';
import {
  generateBlogPost,
  generateBlogStructure,
  scrapper,
  vectorization,
  emptyScrappedTexts,
  deleteSingleUrl,
  getImages,
  autocreateBlog,
  autocreateBlogStream
} from './bloggeneration.js';
import bodyParser from 'body-parser';
import { googleKeywords } from './googleKeyword.js';
import { authcontroller } from './controller/auth.controller.js';
import authenticate from './middleware/auth.js';
import session from 'express-session';
import passport from './middleware/passport.js';
import cors from 'cors';
import helmet from 'helmet';
import { titleController } from './controller/title.controller.js';
import { blogController } from './controller/blog.controller.js';
import { paymentController } from './controller/payment.controller.js';
import { plagarismController } from './controller/plagarism.controller.js';
import { verificationController } from './controller/verification.controller.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { planController } from './controller/plan.controller.js';
import {
  analyzeBrandVoice,
  deleteBrandVoice,
  getBrandVoice,
  getOneBrandVoice,
  storeBrandVoice,
  updateBrandVoice
} from './controller/brandVoice.controller.js';
import {
  deleteAiPersona,
  getAiPersona,
  getOneAiPersona,
  storeAiPersona,
  updateAiPersona
} from './controller/aiPersona.controller.js';
import db from './models/index.js';

import {
  deleteStyleGuide,
  getStyleGuide,
  storeStyleGuide,
  updateStyleGuide
} from './controller/styleGuide.controller.js';
import { webhook } from './middleware/stripe-webhook.js';
import {
  cancelPlan,
  canUpgrade,
  createSetupIntent,
  downgradePlan,
  getAllPlans,
  getPaymentMethodFromID,
  getPaymentMethods,
  getPlan,
  getUserPlanDetail,
  hasPaymentMethod,
  listInvoices,
  purchaseAddon,
  reactivatePlan,
  resumePlan,
  setDefaultCard,
  upgradePlan
} from './controller/stripe-plan.controller.js';
import { getDailyUsage, getUsage, getUsageLog } from './controller/usage.controller.js';
import { languageStore, modelStore } from './controller/languageAndModel.controller.js';
import { createTicket } from './controller/zoho-crm.controller.js';
import { getUserLocation } from './middleware/getUserLocation.js';
import { deleteDraft, editDraft } from './controller/draft.controller.js';
import { sendErrorToDiscord } from './middleware/discord-error-handler.js';
import { updateUser } from './controller/user.controller.js';

export const app = express();
// Use Helmet middleware to set secure headers
app.use(helmet());

const environment = process.env.NODE_ENV || 'development';
// Set up multer storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = 'uploads/';
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 50 * 1024 * 1024 // 10MB*5 in bytes
  }
});

const photoUpload = multer({
  storage: storage,
  limits: {
    fileSize: 1 * 1024 * 1024 // 1MB in bytes
  }
});

// Get the current file URL
const __filename = fileURLToPath(import.meta.url);
// Get the current directory path
const __dirname = path.dirname(__filename);

// Serve static files from the 'uploads' directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

/// stripe webhook for payment
app.post('/webhook', express.raw({ type: 'application/json' }), webhook);

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));

app.use(
  cors({
    origin: `${process.env.CORS_SECURITY_URL}`, // Allow requests from any origin
    credentials: true, // Allow credentials (e.g., cookies) to be sent
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

// for google login intialize passport
app.use(
  session({
    secret: 'your secret key',
    resave: false,
    saveUninitialized: true
  })
);

app.use(passport.initialize());
app.use(passport.session());

app.get('/hello', (req, res) => {
  res.send({ text: 'hello' });
});

//Request to register user
app.post('/register', authcontroller.registerUser);

//Request for capturing leads
app.post('/leads', authcontroller.leadStore);

// get user details
app.get('/getuser', authenticate, authcontroller.getUser);

// get user's feature access based on plan
app.get('/user/feature-access', authenticate, authcontroller.getUserFeatureAccess);

// update user details
app.put('/updateuser', authenticate, photoUpload.single('file'), authcontroller.updateUser);

app.put('/update-user', authenticate, updateUser);

//Request for plagarism
app.post('/plagarism', authenticate, plagarismController.plagarism);

//Request to login user
app.post('/login', authcontroller.loginUser);

//Request to generate blog title
app.post('/generatetitle', authenticate, titleController.titleGenerator);

//Request to get all blogs
app.post('/allblogs', authenticate, blogController.getBlogs);

//Request to get single blog
app.post('/blog', authenticate, blogController.getBlog);

//Request to edit blog
app.post('/editblog/:id', authenticate, blogController.editBlog);

//Request to delete blog
app.post('/deleteblog', authenticate, blogController.deleteBlog);

//Request to download blog
app.get('/download-blog', authenticate, blogController.downloadBlog);

// api for payment
app.post('/subscribe', authenticate, paymentController.subscribe);

// payment verification
app.post('/payment-verification', authenticate, paymentController.paymentVerification);

// cancel subscription
// app.get(
//   "/cancel-subscription",
//   authenticate,
//   paymentController.cancelSubscription
// );

app.post('/razorpay/webhook', paymentController.webhook);

// Request to send email
app.post('/sendEmail', authenticate, verificationController.sendVerificationEmail);

// Request to verify email
app.get('/verifyEmail', authenticate, verificationController.verifyEmail);

// Request to send mobile OTP (disabled - no production Twilio account)
// app.post('/send-mobile-otp', authenticate, verificationController.sendMobileOTP);

// Request to verify mobile OTP (disabled - no production Twilio account)
// app.post('/verify-mobile-otp', authenticate, verificationController.verifyMobileOTP);

// Save mobile number directly without OTP
app.post('/save-mobile-number', authenticate, verificationController.saveMobileNumber);

//Request to change password
app.post('/changepassword', authenticate, authcontroller.changePassword);

// Google login
app.get('/google', authcontroller.googleLogin);
app.get('/google/callback', authcontroller.googleCallback, authcontroller.googleLoginCallback);

//This api is for generating image
app.post('/getImages', authenticate, getImages);

// app.get("/price-details", planController.getPriceDetails);

// This route will get google keywords

app.post('/getKeywords', authenticate, googleKeywords);

//This code is for url scrapping
app.post('/scrapping', authenticate, scrapper);

// This api is to empty the scrappedUrl when someone refreshes the page
app.get('/emptyscrappedurl', authenticate, emptyScrappedTexts);

app.get('/deletesinglescrapurl', authenticate, deleteSingleUrl);

//This is when in first step user will upload all files and vectorization will start
app.post(
  '/vectorization/:uniqueId',
  upload.fields([
    { name: 'file1' },
    { name: 'file2' },
    { name: 'file3' },
    { name: 'file4' },
    { name: 'file5' },
    { name: 'file6' },
    { name: 'file7' },
    { name: 'file8' },
    { name: 'file9' },
    { name: 'file10' }
  ]),
  authenticate,
  vectorization
);

app.post(
  '/headings',
  upload.fields([
    { name: 'file1' },
    { name: 'file2' },
    { name: 'file3' },
    { name: 'file4' },
    { name: 'file5' },
    { name: 'file6' },
    { name: 'file7' },
    { name: 'file8' },
    { name: 'file9' },
    { name: 'file10' }
  ]),
  authenticate,
  generateBlogStructure
);

//This is when user will click on generate blog
app.post('/data', authenticate, generateBlogPost);

app.post('/auto-create', authenticate, autocreateBlog);

app.post('/auto-create-stream', authenticate, autocreateBlogStream);

//SECTION - Language and model selection
app.post('/change-language', authenticate, languageStore);

app.post('/change-model', authenticate, modelStore);

//SECTION - usage data
app.get('/usage', authenticate, getUsage);

app.get('/usage-logs', authenticate, getUsageLog);

app.post('/daily-usage', authenticate, getDailyUsage);

//SECTION - Brand Voice

app.get('/brand-voice', authenticate, getBrandVoice);

app.get('/get-brand-voice', authenticate, getOneBrandVoice);

app.post('/brand-voice', upload.fields([{ name: 'file' }]), authenticate, storeBrandVoice);

app.delete('/brand-voice', authenticate, deleteBrandVoice);

app.post('/brand-voice-analyze', upload.fields([{ name: 'file' }]), authenticate, analyzeBrandVoice);

app.put('/brand-voice', upload.fields([{ name: 'file' }]), authenticate, updateBrandVoice);

//SECTION - Ai Persona

app.get('/ai-persona', authenticate, getAiPersona);

app.get('/get-ai-persona', authenticate, getOneAiPersona);

app.post('/ai-persona', authenticate, storeAiPersona);

app.delete('/ai-persona', authenticate, deleteAiPersona);

app.put('/ai-persona', authenticate, updateAiPersona);

//SECTION - Style Guide

app.get('/style-guide', authenticate, getStyleGuide);

app.post('/style-guide', authenticate, storeStyleGuide);

app.delete('/style-guide', authenticate, deleteStyleGuide);

app.put('/style-guide', authenticate, updateStyleGuide);

//SECTION - Draft

app.post('/save-draft', authenticate, editDraft);

app.post('/delete-draft', authenticate, deleteDraft);

//SECTION - Microsoft login

app.get('/auth/microsoft', passport.authenticate('microsoft', { session: false }));

app.get(
  '/auth/microsoft/redirect',
  passport.authenticate('microsoft', {
    session: false,
    failureRedirect: `${process.env.FRONTEND_URL}/login`
  }),
  async (req, res) => {
    if (!req.user) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=authentication_failed`);
    }
    const isNewUser = req.authInfo?.['isNewUser'];
    try {
      if (isNewUser) {
        /// create customer in stripe
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
        const customer = await stripe.customers.create({
          email: req.user?.['email'],
          name: req.user?.['username']
        });

        /// get the free plan id
        const freePlan = await db.plans.findOne({
          where: { name: 'Free' }
        });

        /// subscribe the user to new plan
        const subscription = await stripe.subscriptions.create({
          customer: customer.id,
          items: [{ price: freePlan?.priceID }]
        });

        /// update the user with customer id and subscription id
        await db.user.update(
          {
            customerId: customer.id,
            subscriptionId: subscription.id
          },
          { where: { id: req.user?.['id'] } }
        );

        // await sendEmail(req.user.email, 'Successfully logged in to bloggr.AI');
      }
    } catch (err) {
      await sendErrorToDiscord(
        {
          error: err,
          methodName: 'microsoftLogin'
        },
        {
          developerError: 'Error in microsoft login'
        }
      );
      return res.status(500).json({ error: 'Internal server error' });
    }
    const token = jwt.sign({ userId: req.user?.['id'], email: req.user?.['email'] }, process.env.JWT_SECRET_KEY);

    res.redirect(`${process.env.FRONTEND_URL}/auth-callback?token=${token}&userId=${req.user?.['id']}`);
  }
);

app.post('/copyleaks/status', (req, res) => {
  console.log('Received Copyleaks Results:', req.body.results);
  res.sendStatus(200); // Acknowledge receipt
});
app.post('/copyleaks/result', (req, res) => {
  console.log('Received Copyleaks Results:', req.body.results);
  res.sendStatus(200); // Acknowledge receipt
});
// app.get('/auth/microsoft', authcontroller.outlookLogin);
// app.get('/auth/microsoft/redirect', authcontroller.outlookCallback, authcontroller.outlookLoginCallback);

//SECTION - Pricing Plans
// Request for fetching user plan details
app.get('/plan-details', authenticate, getUserPlanDetail);
/// get Plan based on id
app.get('/plan', authenticate, getPlan);
/// get all plans
app.get('/plans', authenticate, getAllPlans);
/// upgrade plan
app.post('/upgrade-subscription', authenticate, upgradePlan);
/// downgrade plan
app.post('/downgrade-subscription', authenticate, downgradePlan);
/// cancel subscription
app.post('/cancel-subscription', authenticate, cancelPlan);
/// reactivate subscription
app.get('/reactivate-subscription', authenticate, reactivatePlan);
/// resume subscription
app.get('/resume-subscription', authenticate, resumePlan);
/// check if user can upgrade plan
app.get('/can-upgrade', authenticate, canUpgrade);
/// check if user has default payement method or not
app.get('/has-payment-method', authenticate, hasPaymentMethod);
/// create intent for collecting card details
app.post('/create-intent', authenticate, createSetupIntent);
/// get payment methods of a user
app.get('/payment-methods', authenticate, getPaymentMethods);
/// get single payment method details
app.get('/payment-method/:paymentMethodId', authenticate, getPaymentMethodFromID);
/// set the default card for customer
app.put('/payment-methods/default-card/:cardId/:userId', authenticate, setDefaultCard);
/// puchase add on route
app.post('/buy/add-ons', authenticate, purchaseAddon);
/// list the user invoices
app.get('/invoices/list', authenticate, listInvoices);

//SECTION - ZOHO CRM
app.post('/createticket', authenticate, createTicket);

if (environment === 'development') {
  app.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
  });
} else {
  var privateKey = fs.readFileSync('secrets/bloggrai.key');
  var certificate = fs.readFileSync('secrets/www_bloggr_ai.crt');
  var credentials = { key: privateKey, cert: certificate };

  var httpsServer = https.createServer(credentials, app);
  httpsServer.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
  });
}
