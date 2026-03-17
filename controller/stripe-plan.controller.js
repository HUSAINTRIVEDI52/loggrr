import Stripe from 'stripe';
import db from '../models/index.js';
import { plagarism } from './plagarism.controller.js';
// import { sendErrorToDiscord } from "discord-error-logger";
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import { addCustomerToList, assignTagToContact, removeTagFromContact } from './zoho-campaign.controller.js';

// Attach payment method and set it as default
const attachPaymentMethod = async (customerId, paymentMethodId) => {
  let user;
  try {
    user = await db.user.findOne({ customerId });
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    // Attach the payment method to the customer
    await stripe.paymentMethods.attach(paymentMethodId, {
      customer: customerId
    });

    // Set it as the default payment method
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId }
    });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'attachPaymentMethod' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error attaching payment method'
      }
    );
  }
};

/// check if user has any scheduled subscription
const checkScheduledSubscription = async (customerId) => {
  let user;
  try {
    /// get the user from the database
    user = await db.user.findOne({ where: { customerId } });

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const subscriptions = await stripe.subscriptionSchedules.list({
      customer: customerId,
      limit: 1
    });

    if (subscriptions.data.length > 0) {
      for (let subscription of subscriptions.data) {
        if (subscription.status === 'active') {
          /// release the subscription schedule
          // await stripe.subscriptionSchedules.release(subscription.id);
          return subscription;
        }
      }
    }

    return null;
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'checkScheduledSubscription' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error checking scheduled subscription'
      }
    );
  }
};

export const upgradePlan = async (req, res) => {
  const { userId, newPriceId, paymentMethodId } = req.body;
  let user;
  try {
    // Step 1: Find the user in database
    user = await db.user.findOne({
      where: { id: userId }
    });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.subscriptionId) {
      return res.status(400).json({ message: 'User is not on any plan' });
    }

    /// check if user is already on the selected plan then prevent duplicate update

    if (user.planId === newPriceId) {
      return res.status(400).json({ message: 'You cannot upgrade the same plan' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    // Step 2: Check if the user is on the free plan
    const subscription = await stripe.subscriptions.retrieve(user.subscriptionId);
    const currentPlanId = subscription.items.data[0].price.id;

    const plans = await db.plans.findOne({
      where: { priceID: currentPlanId }
    });

    /// check from which plan is user upgrading i.e. free plan or from paid plan
    if (plans.name === 'Free') {
      // Step 3: Attach payment method and set it as default
      await attachPaymentMethod(user.customerId, paymentMethodId);

      // Step 4: Create a new subscription for the paid plan
      const newSubscription = await stripe.subscriptions.create({
        customer: user.customerId,
        items: [
          {
            price: newPriceId // The new paid plan price ID
          }
        ],
        proration_behavior: 'none', // No prorations as it's a new subscription
        expand: ['latest_invoice.payment_intent']
      });

      // if (newSubscription.status === "active") {
      //   // Step 5: Cancel the free plan subscription
      //   await stripe.subscriptions.cancel(user.subscriptionId);
      // }

      const paymentIntent = newSubscription?.latest_invoice?.payment_intent;

      return res.status(200).json({
        message: 'User successfully upgraded to the paid plan',
        subscription: newSubscription,
        clientSecret: paymentIntent.client_secret,
        invoice: subscription.latest_invoice.id,
        createDate: subscription.start_date,
        alreadyExist: false,
        paymentIntentStatus: paymentIntent.status
      });
    } else {
      /// if user is upgrading a subscription which has downgrade scheduled then release the scheduled subscription
      const scheduledSubcription = await checkScheduledSubscription(user.customerId);
      if (scheduledSubcription) {
        await stripe.subscriptionSchedules.release(scheduledSubcription.id);
      }

      /// Calculate the days passed since the subscription started
      const currentDate = Math.floor(Date.now() / 1000); // Current timestamp in seconds
      const subscriptionStartDate = subscription.start_date; // Subscription start date
      const daysSinceStart = Math.floor((currentDate - subscriptionStartDate) / (24 * 60 * 60)); // Days since start

      const newPlan = await stripe.prices.retrieve(newPriceId);
      let discountAmount = newPlan.unit_amount;
      /// Determine if full or half payment applies
      if (daysSinceStart > 1) {
        // After 15 days: Charge only 50% of the upgraded plan

        discountAmount = Math.floor(newPlan.unit_amount / 2); // 50% discount
      }

      await attachPaymentMethod(user.customerId, paymentMethodId);
      // Step 3: Update the subscription to the new plan with proration
      const updatedSubscription = await stripe.subscriptions.update(user.subscriptionId, {
        items: [
          {
            id: subscription.items.data[0].id, // The subscription item ID for the current plan
            price: newPriceId // Replace the current plan with the new plan
          }
        ],
        /// set to false beacuse if user had cancelled the subscription then it will not CANCEL at month end and will continue
        cancel_at_period_end: false,
        proration_behavior: 'none', // Automatically calculate proration
        expand: ['latest_invoice.payment_intent']
      });

      // console.log("Payment intent", paymentIntent);\

      /// retrive the product associated with the plan
      const product = await stripe.products.retrieve(newPlan.product);

      await stripe.invoiceItems.create({
        customer: user.customerId,
        amount: discountAmount,
        currency: 'usd',
        description: product.name, /// plan name
        metadata: {
          planId: newPriceId, // Store the associated price ID
          purpose: 'Custom payment for plan upgrade' // Additional context
        }
      });

      // Step 4: Immediately charge the prorated amount
      const invoice = await stripe.invoices.create({
        customer: user.customerId,
        subscription: updatedSubscription.id,
        auto_advance: true // Automatically advance the invoice to the next billing period
      });

      // Finalize the invoice before attempting payment
      const finalizedInvoice = await stripe.invoices.finalizeInvoice(invoice.id, {
        auto_advance: true,
        expand: ['payment_intent']
      });

      const paymentIntent = finalizedInvoice?.payment_intent;

      const paymentIntentStatus = paymentIntent?.status;

      // Handle 3D Secure authentication requirement
      if (
        paymentIntentStatus === 'requires_action' ||
        paymentIntentStatus === 'requires_source_action' ||
        paymentIntentStatus === 'requires_confirmation'
      ) {
        return res.status(200).json({
          message: '3D Secure authentication required',
          paymentIntentStatus,
          clientSecret: paymentIntent.client_secret, // Send this to frontend for 3DS authentication
          invoiceId: finalizedInvoice.id
        });
      }

      // Finalize and charge the invoice
      await stripe.invoices.pay(finalizedInvoice.id);

      res.status(200).json({
        message: 'User successfully upgraded to the paid plan',
        subscription: updatedSubscription,
        clientSecret: paymentIntent?.client_secret,
        invoice: subscription.latest_invoice.id,
        createDate: subscription.start_date,
        paymentIntentStatus: paymentIntent.status
      });
    }
  } catch (error) {
    if (error?.code === 'invoice_payment_intent_requires_action') {
      return res.status(200).json({
        message: 'Please check your email for the payment confirmation and upgrade your plan'
      });
    } else {
      await sendErrorToDiscord(
        { error: error, methodName: 'upgradePlan' },
        {
          id: userId,
          email: user?.email,
          developerError: `Failed to upgrade plan ${newPriceId}`
        }
      );
      res.status(500).json({ message: 'Server error', error: error.message });
    }
  }
};

// export const downgradePlan = async (req, res) => {
//   const { userId, newPriceId } = req.body;
//   let user;
//   try {
//     // Find the user in the database
//     user = await db.user.findOne({ where: { id: userId } });
//     if (!user) {
//       return res.status(404).json({ message: "User not found" });
//     }

//     const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
//     const existingSubscription = await stripe.subscriptions.retrieve(
//       user.subscriptionId
//     );

//     /// check if user has any subscription scheduled  before downgrading the plan
//     const scheduledSubcription = await checkScheduledSubscription(
//       user.customerId
//     );

//     /// prevent downgrade if user has any scheduled subscription
//     if (scheduledSubcription) {
//       return res.status(400).json({
//         message: "You can't downgrade your plan as you have a scheduled plan",
//       });
//     }

//     const subscriptionSchedule = await stripe.subscriptionSchedules.create({
//       from_subscription: user.subscriptionId, // Link to the current active subscription
//     });

//     /// update the schedule to downgrade the plan
//     const updatedSchedule = await stripe.subscriptionSchedules.update(
//       subscriptionSchedule.id,
//       {
//         end_behavior: "release", // Keep the subscription active after the schedule ends
//         phases: [
//           {
//             items: [
//               {
//                 price: user.planId, // existing plan id
//                 quantity: 1,
//               },
//             ],
//             end_date: existingSubscription.current_period_end, // End of the current billing cycle
//             start_date: existingSubscription.current_period_start, // Start of the current billing cycle
//           },
//           {
//             items: [
//               {
//                 price: newPriceId, // new plan id
//                 quantity: 1,
//               },
//             ],
//             start_date: existingSubscription.current_period_end, // Start of the next billing cycle

//             // end_date: existingSubscription.current_period_end + 2592000, // End of the next billing cycle
//           },
//         ],
//       }
//     );

//     // Handle the response for deferred downgrades
//     return res.status(200).json({
//       subscriptionId: updatedSchedule.id,
//       message: "Downgrade scheduled for the next billing cycle.",
//     });
//   } catch (err) {
//     await sendErrorToDiscord({ error: err, methodName: "downgradePlan" }, { id: userId, email: user?.email, developerError: "Error downgrading plan" });
//     res.status(500).json({ message: "Error downgrading plan", error: err.message });
//   }
// };

export const downgradePlan = async (req, res) => {
  const { userId, newPriceId } = req.body;
  let user;
  try {
    /// get the plan details from the database
    const newPlan = await db.plans.findOne({ where: { priceID: newPriceId } });
    // Find the user in the database
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const existingSubscription = await stripe.subscriptions.retrieve(user.subscriptionId);

    // Check if a downgrade is already scheduled
    const scheduledSubscription = await checkScheduledSubscription(user.customerId);

    if (scheduledSubscription) {
      /// extract only the selected attribute for phases
      const phases = scheduledSubscription.phases.map(({ items, start_date, end_date }) => ({
        items,
        start_date,
        end_date
      }));

      // If a scheduled downgrade exists, update it instead of preventing a new downgrade
      const updatedSchedule = await stripe.subscriptionSchedules.update(scheduledSubscription.id, {
        end_behavior: 'release',
        phases: [
          phases[0], // Keep the existing phases
          {
            items: [{ price: newPriceId, quantity: 1 }], // New downgrade plan
            start_date: phases[0].end_date // Start after the last scheduled downgrade
          }
        ]
      });

      return res.status(200).json({
        subscriptionId: updatedSchedule.id,
        message: `Downgrade updated: Your plan will change to ${newPlan?.name} at the end of your current billing cycle.`
      });
    }

    // Create a new subscription schedule if no downgrade is already scheduled
    const subscriptionSchedule = await stripe.subscriptionSchedules.create({
      from_subscription: user.subscriptionId
    });

    // Update the schedule to handle the downgrade
    const updatedSchedule = await stripe.subscriptionSchedules.update(subscriptionSchedule.id, {
      end_behavior: 'release',
      phases: [
        {
          items: [{ price: user.planId, quantity: 1 }],
          start_date: existingSubscription.current_period_start,
          end_date: existingSubscription.current_period_end
        },
        {
          items: [{ price: newPriceId, quantity: 1 }],
          start_date: existingSubscription.current_period_end
        }
      ]
    });

    return res.status(200).json({
      subscriptionId: updatedSchedule.id,
      message: `Downgrade scheduled: Your plan will change to ${newPlan?.name} at the end of your current billing cycle.`
    });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'downgradePlan' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error downgrading plan'
      }
    );
    res.status(500).json({ message: 'Error downgrading plan', error: err.message });
  }
};

export const getUserPlanDetail = async (req, res) => {
  const userId = req.query.userId;
  let user;
  try {
    // Find user using userId
    user = await db.user.findOne({ where: { id: userId } });
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Try finding by primary key first if numeric
    let planData;
    if (user.planId && !isNaN(user.planId)) {
        planData = await db.plans.findOne({ where: { priceID: user.planId } });
    }
    
    // If not found (or not numeric), try finding by priceID
    if (!planData) {
        planData = await db.plans.findOne({
          where: { priceID: user.planId }
        });
    }

    /// if user is not assign the plan yet send the dummy data
    if (!planData) {
      planData = await db.plans.findOne({ where: { name: 'Free' } });
      const freePlanDetails = [
        {
          name: 'Blog Generation',
          value: `${planData.blogCount}/mo`,
          price: `$0/mo `
        },
        {
          name: 'File Uploads',
          value: `${planData.fileCount} File/Blog`,
          price: null
        },
        {
          name: 'Embedding Words',
          value: `${planData.embeddingLimit / 1000}k`,
          price: null
        },
        {
          name: 'Keyword Research',
          value: planData.keywordResearch,
          price: null
        },
        {
          name: 'MultiLanguage Support',
          value: planData.multiLanguage,
          price: null
        },
        {
          name: 'Plagiarism Checks',
          value: planData.plagarismCheckCount,
          price: null
        }
      ];

      return res.status(200).json({
        planId: planData.priceID,
        billingType: 'month',
        name: 'Free',
        details: freePlanDetails
      });
    }

    /// get the plan billing type from stripe
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const price = await stripe.prices.retrieve(user.planId);
    let details = [
      {
        name: 'Blog Generation',
        value: `${planData.dataValues.blogCount}/mo`,
        price: `$${price.unit_amount / 100}/mo `
      },
      {
        name: 'File Uploads',
        value: `${planData.dataValues.fileCount} File/Blog`,
        price: null
      },
      {
        name: 'Embedding Words',
        value: `${planData.dataValues.embeddingLimit / 1000}k`,
        price: null
      },
      {
        name: 'Keyword Research',
        value: planData.dataValues.keywordResearch,
        price: null
      },
      {
        name: 'MultiLanguage Support',
        value: planData.dataValues.multiLanguage,
        price: null
      },
      {
        name: 'Plagiarism Checks',
        value: planData.dataValues.plagarismCheckCount,
        price: null
      }
    ];

    const plan = {
      planId: user.planId,
      billingType: price.recurring.interval,
      name: planData.dataValues.name,
      details
    };

    /// check if the current subscription is cancelled or not
    const subscription = await stripe.subscriptions.retrieve(user?.subscriptionId);

    if (subscription.cancel_at_period_end) {
      //   plan.cancellationDate = new Date(
      //     subscription.cancel_at * 1000
      //   ).toLocaleDateString();
      plan.cancellationDate = subscription.cancel_at;
    }

    /// get the details of the subscription i.e. if any cancellation is scheduled or downgrade is scheduled
    const scheduledSubscription = await checkScheduledSubscription(user.customerId);

    if (scheduledSubscription) {
      const downgradePlanPriceID = scheduledSubscription.phases?.[1]?.items?.[0].price;
      // If the user's current plan already matches the downgrade plan, it's already applied so no need to show downgrade scheduled any more
      if (downgradePlanPriceID === user?.planId) return res.status(200).json(plan);

      /// if any downgrade is scheduled then add the details to the plan object. it will be in 2nd phase
      const scheduledPlanDate = scheduledSubscription.phases[1].start_date;
      plan.downgradeScheduleDate = scheduledPlanDate;
      /// add the plan name to the plan object
      const downgradePlan = await db.plans.findOne({
        where: { priceID: downgradePlanPriceID }
      });
      plan.downgradePlan = downgradePlan.name;
    }

    return res.status(200).json(plan);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getUserPlanDetail' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error getting user plan detail'
      }
    );
    res.status(500).json({ message: 'Error getting user plan detail', error: err.message });
  }
};

export const getAllPlans = async (req, res) => {
  try {
    let allPlans = await db.plans.findAll({
      order: [['id', 'ASC']]
    });

    /// get price and billing type from stripe
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const prices = await stripe.prices.list({
      limit: 100
    });

    allPlans = allPlans.map((plan) => {
      const price = prices.data.find((price) => price.id === plan.priceID);
      return {
        ...plan.dataValues,
        price: price.unit_amount / 100,
        billingType: price.recurring.interval
      };
    });
    return res.status(200).json(allPlans);
  } catch (err) {
    console.log(err);
    await sendErrorToDiscord({ error: err, methodName: 'getAllPlans' }, { developerError: 'Error fetching plans' });
    return res.status(500).json({ message: 'Error fetching plans' });
  }
};

export const getPlan = async (req, res) => {
  try {
    const planId = req.query.planId;

    let plan = await db.plans.findOne({ where: { priceID: planId } });

    if (!plan) {
      return res.status(404).json({ message: 'Plan not found' });
    }

    /// add the price and billing type from stripe
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const price = await stripe.prices.retrieve(planId);

    plan = {
      name: plan.name,
      price: price.unit_amount / 100,
      billingType: price.recurring.interval,
      blogCount: plan.blogCount,
      fileCount: plan.fileCount,
      embeddingLimit: plan.embeddingLimit / 1000,
      plagarismCheckCount: plan.plagarismCheckCount
    };

    return res.status(200).json(plan);
  } catch (err) {
    await sendErrorToDiscord({ error: err, methodName: 'getPlan' }, { developerError: 'Error fetching plan' });
    return res.status(500).json({ message: 'Error fetching plan' });
  }
};

export const canUpgrade = async (req, res) => {
  let planName, userId, user;
  try {
    planName = req.query.planName;
    userId = req.query.userId;

    /// get user plan
    user = await db.user.findOne({ where: { id: userId } });
    
    // Try finding by primary key first if numeric
    let userPlan;
    if (user && user.planId && !isNaN(user.planId)) {
        userPlan = await db.plans.findOne({ where: { priceID: user.planId } });
    }
    
    // If not found (or not numeric), try finding by priceID
    if (!userPlan && user && user.planId) {
        userPlan = await db.plans.findOne({
          where: { priceID: user.planId }
        });
    }

    if (!userPlan) {
        // Fallback or error
        return res.status(200).json({ canUpgrade: true, message: 'Plan not found, assuming can upgrade' });
    }

    /// check for upgrade i.e if user is on free he can upgrade to paid plan basic , pro or agency and so on
    const requestedPlan = planName;

    if (userPlan.name.toLowerCase() === 'Free'.toLowerCase()) {
      return res.status(200).json({ canUpgrade: true });
    }

    /// if user is on Basic plan
    if (userPlan.name.toLowerCase() === 'Basic'.toLowerCase()) {
      /// check if the the requested plan is pro or agency
      if (
        requestedPlan.toLowerCase() === 'Pro'.toLowerCase() ||
        requestedPlan.toLowerCase() === 'Agency'.toLowerCase()
      ) {
        return res.status(200).json({ canUpgrade: true });
      } else {
        return res.status(200).json({ canUpgrade: false });
      }
    } else if (userPlan.name.toLowerCase() === 'Pro'.toLowerCase()) {
      if (requestedPlan.toLowerCase() === 'Agency'.toLowerCase()) {
        return res.status(200).json({ canUpgrade: true });
      } else {
        return res.status(200).json({ canUpgrade: false });
      }
    } else if (userPlan.name.toLowerCase() === 'Agency'.toLowerCase()) {
      return res.status(200).json({ canUpgrade: false });
    } else {
      return res.status(200).json({ canUpgrade: false });
    }
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'canUpgrade' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error checking upgrade'
      }
    );
    return res.status(500).json({ message: 'Error checking upgrade' });
  }
};

export const cancelPlan = async (req, res) => {
  let userId, user;
  try {
    userId = req.body.userId;
    const cancelReason = req.body?.cancelReason;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    /// check if user has any subscription scheduled  before cancelling the plan and cancel it
    const scheduledSubcription = await checkScheduledSubscription(user.customerId);
    /// release the scheduled subscription
    if (scheduledSubcription) {
      await stripe.subscriptionSchedules.release(scheduledSubcription.id);
    }

    /// cancel the plan at the end of the billing cycle and add the reason in metadata so it is passed when the subscription is deleted
    const subscription = await stripe.subscriptions.update(user.subscriptionId, {
      cancel_at_period_end: true,
      cancellation_details: {
        comment: cancelReason?.comment,
        feedback: cancelReason?.feedback
      }
    });

    // await db.user.update(
    //   {
    //     subscriptionId: null,
    //     planId: null,
    //   },
    //   {
    //     where: { id: userId },
    //   }
    // );

    // await addCustomerToList(process.env.ZOHO_LIST_CANCEL_PLAN, user.email);
    await assignTagToContact('Subscription cancel', user.email);

    return res.status(200).json({
      message: 'Subscription cancellation scheduled at the end of the billing cycle',
      subscription
    });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'cancelPlan' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error cancelling plan'
      }
    );
    return res.status(500).json({ message: 'Error cancelling plan' });
  }
};

export const reactivatePlan = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    /// resume the subscription
    const resumedSubscription = await stripe.subscriptions.update(user.subscriptionId, {
      cancel_at_period_end: false
    });

    await removeTagFromContact('Subscription cancel', user.email);

    // const tag = await db.tag.findOne({
    //   where: { slug: 'cancel-subscription' }
    // });
    // await removeTagFromContact(user.contactId, tag.dataValues.tagId);

    return res.status(200).json({
      message: 'Subscription resumed successfully',
      subscription: resumedSubscription
    });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'resumePlan' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error resuming plan'
      }
    );
    return res.status(500).json({ message: 'Error resuming plan' });
  }
};

/// remove the downgrade scheduled
export const resumePlan = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const scheduledSubcription = await checkScheduledSubscription(user.customerId);

    /// if there are downgrade scheduled then release it
    if (scheduledSubcription) {
      await stripe.subscriptionSchedules.release(scheduledSubcription.id);

      return res.status(200).json({
        message: 'Downgrade scheduled removed successfully'
      });
    }

    return res.status(200).json({
      message: 'No downgrade scheduled'
    });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'resumePlan' },
      { id: userId, email: user?.email, developerError: 'Error resuming plan' }
    );
    return res.status(500).json({ message: 'Error resuming plan' });
  }
};

export const hasPaymentMethod = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const customer = await stripe.customers.retrieve(user.customerId);

    if (!customer.invoice_settings.default_payment_method) {
      return res.status(200).json({ hasPaymentMethod: false });
    }

    return res.status(200).json({ hasPaymentMethod: true });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'hasPaymentMethod' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error checking payment method'
      }
    );
    return res.status(500).json({ message: 'Error checking payment method' });
  }
};

export const createSetupIntent = async (req, res) => {
  let user;
  try {
    const { userId } = req.body;

    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const setupIntent = await stripe.setupIntents.create({
      customer: user.customerId,
      automatic_payment_methods: {
        enabled: true
      },
      usage: 'off_session'
    });

    return res.status(200).json({ clientSecret: setupIntent.client_secret });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'createSetupIntent' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error creating setup intent'
      }
    );
    return res.status(500).json({ message: 'Error creating setup intent' });
  }
};

export const getPaymentMethods = async (req, res) => {
  let userId, user;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    
    // Fetch both in parallel to reduce wait time
    const [paymentMethods, customer] = await Promise.all([
      stripe.paymentMethods.list({
        customer: user.customerId,
        type: 'card'
      }),
      stripe.customers.retrieve(user.customerId)
    ]);

    /// get the default card id
    const defaultCardId = customer.invoice_settings.default_payment_method;

    return res.status(200).json({ cards: paymentMethods.data, defaultCardId });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getPaymentMethods' },
      {
        id: userId,
        email: user?.email,
        developerError: 'Error fetching payment methods'
      }
    );
    return res.status(500).json({ message: 'Error fetching payment methods' });
  }
};

export const getPaymentMethodFromID = async (req, res) => {
  try {
    const { paymentMethodId } = req.params;

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);

    /// format the response
    const paymentMethodDetails = {
      last4: paymentMethod.card.last4,
      expiryDate: `${paymentMethod.card.exp_month}/${paymentMethod.card.exp_year}`,
      brand: paymentMethod.card.brand,

      name: paymentMethod.billing_details.name,
      address: paymentMethod.billing_details.address.line1,
      city: paymentMethod.billing_details.address.city,
      state: paymentMethod.billing_details.address.state,
      postalCode: paymentMethod.billing_details.address.postal_code,
      email: paymentMethod.billing_details.email,
      country: paymentMethod.billing_details.address.country
    };

    return res.status(200).json(paymentMethodDetails);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getPaymentMethodFromID' },
      { developerError: 'Error fetching payment method' }
    );
    return res.status(500).json({ message: 'Error fetching payment method' });
  }
};

export const setDefaultCard = async (req, res) => {
  let user;
  try {
    const { userId, cardId } = req.params;
    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    /// update the customer billing address from the payment method id
    const paymentMethodDetails = await stripe.paymentMethods.retrieve(cardId);
    await stripe.customers.update(user.customerId, {
      invoice_settings: { default_payment_method: cardId },
      address: {
        line1: paymentMethodDetails.billing_details.address.line1,
        line2: paymentMethodDetails.billing_details.address.line2,
        city: paymentMethodDetails.billing_details.address.city,
        state: paymentMethodDetails.billing_details.address.state,
        postal_code: paymentMethodDetails.billing_details.address.postal_code,
        country: paymentMethodDetails.billing_details.address.country
      }
    });

    return res.status(200).json({ message: 'Default card set successfully' });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'setDefaultCard' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error setting default card'
      }
    );
    return res.status(500).json({ message: 'Error setting default card' });
  }
};

// export const purchaseAddon = async (req, res) => {
//   let user;
//   try {
//     const { userId, blog, blogRegeneration, plagiarismCheck, paymentMethodId } =
//       req.body;

//     // Find the user in the database
//     user = await db.user.findOne({ where: { id: userId } });
//     if (!user) {
//       return res.status(404).json({ message: "User not found" });
//     }

//     const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

//     /// find the price ID of the addons
//     const blogAddon = await db.add_ons.findOne({ where: { name: "Blog" } });
//     const regenerationBlogAddon = await db.add_ons.findOne({
//       where: { name: "Regeneration Blog" },
//     });
//     const plagiarismCheckAddon = await db.add_ons.findOne({
//       where: { name: "Plagiarism Check" },
//     });

//     /// create one invoice item for each addon if its count is greater than 0
//     if (blog > 0) {
//       await stripe.invoiceItems.create({
//         customer: user.customerId,
//         price: blogAddon.priceID,
//         quantity: blog,
//         description: `Blog Add On x ${blog} blogs`,
//       });
//     }

//     if (blogRegeneration > 0) {
//       await stripe.invoiceItems.create({
//         customer: user.customerId,
//         price: regenerationBlogAddon.priceID,
//         quantity: blogRegeneration,
//         description: `Regeneration Blog Add On x ${blogRegeneration} blogs`,
//       });
//     }

//     if (plagiarismCheck > 0) {
//       await stripe.invoiceItems.create({
//         customer: user.customerId,
//         price: plagiarismCheckAddon.priceID,
//         quantity: plagiarismCheck,
//         description: `Plagiarism Check Add On x ${plagiarismCheck} checks`,
//       });
//     }

//     // Attach payment method and set it as default
//     await attachPaymentMethod(user.customerId, paymentMethodId);

//     // Create the invoice (auto_advance: false to allow review)
//     const invoice = await stripe.invoices.create({
//       customer: user.customerId,
//       // auto_advance: true, // Automatically finalize the invoice
//       description: "Invoice for add-on purchases",
//       subscription: user.subscriptionId,
//       metadata: {
//         purchase: "add-ons",
//       },
//     });

//     // Attempt to pay the finalized invoice
//     const paidInvoice = await stripe.invoices.pay(invoice.id);

//     // Get PaymentIntent status
//     const paymentIntent = await stripe.paymentIntents.retrieve(
//       paidInvoice.payment_intent
//     );

//     return res.status(200).json({
//       message: "Add-ons purchased successfully",
//       invoice,
//       paymentIntentStatus: paymentIntent.status,
//       clientSecret: paymentIntent.client_secret,
//     });
//   } catch (error) {
//     await sendErrorToDiscord(
//       { error, methodName: "purchaseAddon" },
//       {
//         id: user?.id,
//         email: user?.email,
//         developerError: "Error purchasing add-ons",
//       }
//     );
//     res.status(500).json({
//       message: "Server error when processing add-on purchase",
//       error: error.message,
//     });
//   }
// };

export const purchaseAddon = async (req, res) => {
  let user;
  try {
    const { userId, blog, plagiarismCheck, paymentMethodId } = req.body;

    // Find the user in the database
    user = await db.user.findOne({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    // Find add-on prices
    const blogAddon = await db.add_ons.findOne({ where: { name: 'Blog' } });
    const plagiarismCheckAddon = await db.add_ons.findOne({
      where: { name: 'Plagiarism Check' }
    });

    // Create invoice items
    if (blog > 0) {
      await stripe.invoiceItems.create({
        customer: user.customerId,
        price: blogAddon.priceID,
        quantity: blog,
        description: `Blog Add On x ${blog} blogs`
      });
    }

    if (plagiarismCheck > 0) {
      await stripe.invoiceItems.create({
        customer: user.customerId,
        price: plagiarismCheckAddon.priceID,
        quantity: plagiarismCheck,
        description: `Plagiarism Check Add On x ${plagiarismCheck} checks`
      });
    }

    // Attach payment method and set it as default
    await attachPaymentMethod(user.customerId, paymentMethodId);

    // Create the invoice but DO NOT auto-advance (let user confirm if needed)
    const invoice = await stripe.invoices.create({
      customer: user.customerId,
      auto_advance: true, // Automatically finalize the invoice
      description: 'Invoice for add-on purchases',
      subscription: user.subscriptionId,
      metadata: { purchase: 'add-ons' }
    });

    // Finalize the invoice before attempting payment
    const finalizedInvoice = await stripe.invoices.finalizeInvoice(invoice.id, {
      auto_advance: true,
      expand: ['payment_intent']
    });

    const paymentIntent = finalizedInvoice?.payment_intent;

    // // Get PaymentIntent ID from the finalized invoice
    // const paymentIntentId = finalizedInvoice?.payment_intent;

    // if (!paymentIntentId) {
    //   return res
    //     .status(500)
    //     .json({ message: "Failed to create PaymentIntent" });
    // }

    // // Retrieve PaymentIntent
    // const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    const paymentIntentStatus = paymentIntent?.status;

    // Handle 3D Secure authentication requirement
    if (
      paymentIntentStatus === 'requires_action' ||
      paymentIntentStatus === 'requires_source_action' ||
      paymentIntentStatus === 'requires_confirmation'
    ) {
      return res.status(200).json({
        message: '3D Secure authentication required',
        paymentIntentStatus,
        clientSecret: paymentIntent.client_secret, // Send this to frontend for 3DS authentication
        invoiceId: finalizedInvoice.id
      });
    }

    // If no additional action is required, complete the payment
    const paidInvoice = await stripe.invoices.pay(finalizedInvoice.id);

    return res.status(200).json({
      message: 'Add-ons purchased successfully',
      invoice: paidInvoice,
      paymentIntentStatus: paidInvoice.status
    });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'purchaseAddon' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error purchasing add-ons'
      }
    );
    res.status(500).json({
      message: 'Server error when processing add-on purchase',
      error: error.message
    });
  }
};

export const listInvoices = async (req, res) => {
  let user;
  try {
    let { userId, limit, starting_after } = req.query;

    user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    /// get the invoice and skip 0$ invoices
    const invoices = await stripe.invoices.list({
      customer: user.customerId,
      limit: limit || 10,
      starting_after: starting_after || undefined
    });

    const refunds = await listCustomerRefunds(user.customerId);
    // Filter out invoices with 0$ amount
    const filteredInvoices = invoices.data.filter((invoice) => invoice.amount_due > 0);

    /// prepare the data as per front-end
    const invoiceDataSource = await filteredInvoices.map((invoice) => {
      return new Promise(async (resolve, reject) => {
        // console.log(invoice);
        let invoiceUrl, datePaid;
        if (invoice.status === 'paid' && invoice.charge) {
          // Retrieve charge details to get the receipt URL
          const charge = await stripe.charges.retrieve(invoice.charge);
          datePaid = new Date(invoice.status_transitions.paid_at * 1000).toLocaleDateString('en-GB');
          invoiceUrl = charge.receipt_url; // ✅ Receipt URL if paid
        } else {
          datePaid = 'Not Paid';
          invoiceUrl = invoice.hosted_invoice_url; // ❌ Payment link if unpaid
        }

        resolve({
          key: invoice.id,
          invoiceId: invoice.id,
          invoiceDate: new Date(invoice.created * 1000).toLocaleDateString('en-GB'),
          datePaid,
          amount: invoice.amount_due / 100,
          status: invoice.status,
          invoicePDF: invoiceUrl,
          reason: invoice.billing_reason
        });
      });
    });
    const refundDataSource = refunds.map((refund) => ({
      key: refund.id,
      invoiceId: refund.id,
      type: 'refund',
      invoiceDate: new Date(refund.created * 1000).toLocaleDateString('en-GB'),
      datePaid: new Date(refund.created * 1000).toLocaleDateString('en-GB'),
      amount: refund.amount / 100, // Negative since it's a refund
      status: refund.status,
      receiptNumber: refund.receipt_number,
      reason: refund.reason
    }));
    const combinedDataSource = [...refundDataSource, ...(await Promise.all(invoiceDataSource))];

    // 4. Sort by Date (Newest First)
    combinedDataSource.sort((a, b) => {
      const [aDay, aMonth, aYear] = a.invoiceDate.split('/').map(Number);
      const [bDay, bMonth, bYear] = b.invoiceDate.split('/').map(Number);

      const aDateObj = new Date(aYear, aMonth - 1, aDay).getTime();
      const bDateObj = new Date(bYear, bMonth - 1, bDay).getTime();

      return bDateObj - aDateObj;
    });

    await Promise.all(combinedDataSource).then((val) => {
      return res.status(200).json(val);
    });
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      { error, methodName: 'listInvoices' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error listing invoices'
      }
    );
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
async function listCustomerRefunds(customerId) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  try {
    // Get charges for the customer
    const charges = await stripe.charges.list({
      customer: customerId,
      limit: 100 // adjust as needed, max 100 at a time
    });

    const refundsList = [];

    // Loop through charges to get refunds for each
    for (const charge of charges.data) {
      if (charge.refunded || charge.amount_refunded > 0) {
        const refunds = await stripe.refunds.list({
          charge: charge.id
        });

        // Push refund details into your list
        refundsList.push(...refunds.data);
      }
    }

    console.log('Refunds for customer:', refundsList);
    return refundsList;
  } catch (error) {
    console.error('Error fetching customer refunds:', error.message);
  }
}
