import Stripe from 'stripe';
import db from '../models/index.js';
import { sendErrorToDiscord } from './discord-error-handler.js';
import { handleUsage } from '../helpers/handleUsage.js';
import { addTagToContact, removeTagFromContact } from '../controller/campaign.controller.js';
import { addCustomerToList, assignTagToContact } from '../controller/zoho-campaign.controller.js';

/// stripe webhook for payment
export const webhook = async (req, res) => {
  /// validate the signature if it from stripe
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let sig = req.headers['stripe-signature'];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    await sendErrorToDiscord(
      {
        error: err,
        methodName: 'stripe-webhook'
      },
      {
        developerError: 'Error in validating stripe webhook signature'
      }
    );
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  /// handle the event
  switch (event.type) {
    /// subscription created event
    case 'customer.subscription.created': {
      try {
        // const subscription = event.data.object;
        // if (subscription.status === "active") {
        //   // Extract customer ID and subscription details
        //   const customerId = subscription.customer;
        //   const planExpiryDate = new Date(
        //     subscription.current_period_end * 1000
        //   ); // Convert Unix timestamp to JS Date
        //   /// get the plan id
        //   const planId = subscription.items.data[0].price.id;
        //   /// cancel the subscription if user if purchasing the paid plan from the free plan
        //   const user = await db.user.findOne({
        //     where: {
        //       customerId,
        //     },
        //   });
        //   /// get the free plan details
        //   const freePlan = await db.plans.findOne({
        //     where: {
        //       name: "Free",
        //     },
        //   });
        //   console.log(
        //     "Before deleting the free subscription",
        //     user.planId,
        //     freePlan.priceID
        //   );
        //   if (user.planId === freePlan.priceID) {
        //
        //     await stripe.subscriptions.cancel(user.subscriptionId);
        //     console.log(
        //       "Subscription cancelled at the time of created as user is on free plan"
        //     );
        //   }
        //   // update the user plan details after successful subscription
        //   await db.user.update(
        //     {
        //       planId,
        //       planExpiry: planExpiryDate,
        //       subscriptionId: subscription.id,
        //     },
        //     {
        //       where: {
        //         customerId,
        //       },
        //     }
        //   );
        //   console.log(
        //     "User plan details updated after subscription created successfully"
        //   );
        // }
        // console.log("Subscription created event");
      } catch (error) {
        await sendErrorToDiscord(
          {
            error,
            methodName: 'customer.subscription.created'
          },
          {
            developerError: 'Error in customer subscription created'
          }
        );
      }

      break;
    }
    case 'customer.subscription.updated': {
      try {
        // const subscription = event.data.object;
        // // Extract customer ID and subscription details
        // const customerId = subscription.customer;
        // const planExpiryDate = new Date(subscription.current_period_end * 1000); // Convert Unix timestamp to JS Date
        // /// get the plan id
        // const planId = subscription.items.data[0].price.id;
        // // update the user plan details after successful subscription
        // await db.user.update(
        //   {
        //     planId,
        //     planExpiry: planExpiryDate,
        //   },
        //   {
        //     where: {
        //       customerId,
        //     },
        //   }
        // );
        // // Update the existing record
        // await existingUsage.update({
        //   blogLimit: plan.blogCount,
        //   // blogCreated: 0,
        //   blogRegenerationLimit: plan.regenerationBlogCount,
        //   // blogRegenerated: 0,
        //   plagarismCheckLimit: plan.plagarismCheckCount,
        //   // plagarismChecked: 0,
        // });
      } catch (error) {
        await sendErrorToDiscord(
          {
            error,
            methodName: 'customer.subscription.updated'
          },
          {
            developerError: 'Error in customer subscription updated'
          }
        );
      }
      break;
    }
    case 'customer.subscription.deleted': {
      let customerId, user;
      try {
        const subscription = event.data.object;
        // Extract customer ID and subscription details
        customerId = subscription.customer;
        user = await db.user.findOne({
          where: {
            customerId: customerId
          }
        });

        /// now set a new subscription to Free for the user at the start of his next billing cycle
        const freePlan = await db.plans.findOne({
          where: {
            name: 'Free'
          }
        });

        /// only create a new subscription if the user is not already on the free plan
        /// retrive active user subcription status
        const currentUserSubscription = await stripe.subscriptions.retrieve(user.subscriptionId);

        /// if user is not on the free plan then only create new subscription for the free plan
        if (user.planId !== freePlan.priceID && currentUserSubscription.status === 'canceled') {
          /// store the cancellation details in db
          await db.feedback.create({
            userId: user.id,
            feedback: currentUserSubscription?.cancellation_details?.feedback,
            comment: currentUserSubscription?.cancellation_details?.comment
          });
          // Create a new subscription for the free plan and start from the end of current plan
          const newSubscription = await stripe.subscriptions.create({
            customer: customerId,
            items: [
              {
                price: freePlan.priceID // The new free plan price ID
              }
            ],
            proration_behavior: 'none' // No prorations as it's a new subscription
          });

          // Update the user in database
          await db.user.update(
            {
              subscriptionId: newSubscription.id,
              planId: freePlan.priceID
            },
            {
              where: {
                customerId
              }
            }
          );
          await assignTagToContact('Free Plan', user.email);
        }
      } catch (error) {
        await sendErrorToDiscord(
          {
            error,
            methodName: 'customer.subscription.deleted'
          },
          {
            id: user?.id,
            email: user?.email,
            developerError: `Error in customer subscription deleted for user ${user?.username}`
          }
        );
      }
      break;
    }
    case 'invoice.payment_succeeded': {
      let user;
      try {
        const invoice = event.data.object;

        /// if purchase is of add ons then no need to update the user plan details just assign the credits
        if (invoice.metadata?.purchase === 'add-ons') {
          /// get the user details
          user = await db.user.findOne({
            where: {
              customerId: invoice.customer
            }
          });
          /// iterate through the data items and assign the credits to the user
          for (let item of invoice.lines.data) {
            const addOn = await db.add_ons.findOne({
              where: {
                priceID: item.price.id
              }
            });

            /// get the user usage details
            const userUsage = await db.user_usages.findOne({
              where: {
                userId: user.id
              }
            });

            /// assign the credits to the user
            if (addOn.name === 'Blog') {
              await userUsage.increment('blogLimit', {
                by: item.quantity
              });
              await handleUsage(
                item.quantity,
                0,
                userUsage.blogLimit - userUsage.blogCreated,
                0,
                user?.id,
                'through add-ons'
              );
            } else if (addOn.name === 'Plagiarism Check') {
              await userUsage.increment('plagarismCheckLimit', {
                by: item.quantity
              });
              await handleUsage(
                0,
                item.quantity,
                0,
                userUsage.plagarismCheckLimit - userUsage.plagarismChecked,
                user?.id,
                'through add-ons'
              );
            }
          }
        } else {
          const customerId = invoice.customer;

          /// get the user details
          user = await db.user.findOne({
            where: {
              customerId
            }
          });
          /// extract the plan id
          let planId = invoice.lines.data[0].pricing.price_details.price;

          /// get the plan details
          let plan = await db.plans.findOne({
            where: {
              priceID: planId
            }
          });

          /// it means the customer has upgraded the plan and custom invoice voice created
          /// if the plan does't exist in DB means we need to identify the plan from invoice item metadata
          if (!plan) {
            const metadata = invoice.lines.data[0]?.metadata;
            const planId = metadata.planId;
            plan = await db.plans.findOne({
              where: {
                priceID: planId
              }
            });
          }

          /// cancel the subscription if user if purchasing the paid plan from the free plan

          /// get the free plan details
          const freePlan = await db.plans.findOne({
            where: {
              name: 'Free'
            }
          });

          const oldPlan = user.planId;
          const oldName = await db.plans.findOne({
            where: {
              priceID: oldPlan
            },
            attributes: ['name'],
            raw: true
          });

          switch (plan.dataValues.name) {
            case 'Basic':
              // await addCustomerToList(process.env.ZOHO_LIST_BASIC, user.email);
              await assignTagToContact('Basic Plan', user.email);
              break;

            case 'Pro':
              // await addCustomerToList(process.env.ZOHO_LIST_PRO, user.email);
              await assignTagToContact('Pro Plan', user.email);

              break;

            case 'Agency':
              // await addCustomerToList(process.env.ZOHO_LIST_AGENCY, user.email);
              await assignTagToContact('Agency Plan', user.email);
              break;
          }

          if (user.planId === freePlan.priceID) {
            /// but only cancel if user is purchasing paid plan
            if (plan.priceID != freePlan.priceID) {
              await stripe.subscriptions.cancel(user.subscriptionId);
            }
          }

          /// update the expiry / subscription / plan details for the user
          /// get the subscription id
          const subscriptionId = invoice.subscription;
          /// get the subscrtion expiry date
          const planExpiryDate = new Date(invoice.lines.data[0].period.end * 1000);
          planId = plan.priceID;

          // update the user plan details after successful subscription payment
          await db.user.update(
            {
              planId,
              planExpiry: planExpiryDate,
              subscriptionId: subscriptionId
            },
            {
              where: {
                customerId
              }
            }
          );

          /// upsert the user usage details
          const existingUsage = await db.user_usages.findOne({
            where: { userId: user.id }
          });

          /// if the plan purchased is free don't carry forward the limits only carry forward if user has purchased any add ons
          if (oldPlan === freePlan.priceID) {
            /// carry forward all the limits remainaing  till max cap of ROLL_OVER_LIMIT
            // const rollOverLimit = Number(process.env.ROLL_OVER_LIMIT);

            /// first check if the user has any add ons purchased if yes then carry forward the limits
            // let newBlogLimit = plan.blogCount;
            // if (existingUsage.blogLimit > plan.blogCount) {
            //   /// Blog limit
            //   const currentBlogLimit =
            //     existingUsage.blogLimit - existingUsage.blogCreated;
            //   const carryForwardBlogs =
            //     currentBlogLimit >= rollOverLimit
            //       ? rollOverLimit
            //       : currentBlogLimit;
            //   /// assuming first using the add ons and then the default blog limit
            //   newBlogLimit =
            //     plan.blogCount + (carryForwardBlogs - plan.blogCount);
            // }

            // let newBlogRegenerationLimit = plan.regenerationBlogCount;
            // if (
            //   existingUsage.blogRegenerationLimit > plan.regenerationBlogCount
            // ) {
            //   /// Blog Regeneration limit
            //   const currentBlogRegenerationLimit =
            //     existingUsage.blogRegenerationLimit -
            //     existingUsage.blogRegenerated;
            //   const carryForwardBlogRegeneration =
            //     currentBlogRegenerationLimit >= rollOverLimit
            //       ? rollOverLimit
            //       : currentBlogRegenerationLimit;
            //   /// assuming first using the add ons and then the default regeneration limit
            //   newBlogRegenerationLimit =
            //     plan.regenerationBlogCount +
            //     (carryForwardBlogRegeneration - plan.regenerationBlogCount);
            // }

            // let newPlagarismCheckLimit = plan.plagarismCheckCount;
            // if (existingUsage.plagarismCheckLimit > plan.plagarismCheckCount) {
            //   /// Plagarism Check limit
            //   const currentPlagarismCheckLimit =
            //     existingUsage.plagarismCheckLimit -
            //     existingUsage.plagarismChecked;
            //   const carryForwardPlagarismCheck =
            //     currentPlagarismCheckLimit >= rollOverLimit
            //       ? rollOverLimit
            //       : currentPlagarismCheckLimit;
            //   /// assuming first using the add ons and then the default plagarism check limit
            //   newPlagarismCheckLimit =
            //     plan.plagarismCheckCount +
            //     (carryForwardPlagarismCheck - plan.plagarismCheckCount);
            // }

            await existingUsage.update({
              blogLimit: plan?.blogCount,
              plagarismCheckLimit: plan?.plagarismCheckCount,
              blogCreated: 0,
              plagarismChecked: 0
            });
            /// handle the usage
            await handleUsage(
              plan.blogCount,
              plan.plagarismCheckCount,
              plan.blogCount,
              plan.plagarismCheckCount,
              user?.id,
              'via plan'
            );

            /// break the case as no need to carry forward the limits
            break;
          }

          if (!existingUsage) {
            await db.user_usages.create({
              userId: user.id,
              blogLimit: plan.blogCount,
              blogCreated: 0,
              plagarismCheckLimit: plan.plagarismCheckCount,
              plagarismChecked: 0
            });

            /// handle the usage
            await handleUsage(
              plan?.blogCount,
              plan?.plagarismCheckCount,
              plan?.blogCount,
              plan?.plagarismCheckCount,
              user?.id,
              'via plan'
            );
          } else {
            /// get the plan amount from stripe
            const planAmount = await stripe.prices.retrieve(plan.priceID);
            /// if the invoice amount if half the plan actual amount then half the limits

            if (invoice.amount_paid != 0 && invoice.amount_paid === Math.floor(planAmount.unit_amount / 2)) {
              plan.blogCount = Math.floor(plan.blogCount / 2);
              plan.plagarismCheckCount = Math.floor(plan.plagarismCheckCount / 2);
            }

            /// if user is moving to free plan then don't carry forward the limits and reset its limit
            if (plan.priceID === freePlan.priceID) {
              await existingUsage.update({
                blogLimit: plan.blogCount,
                plagarismCheckLimit: plan.plagarismCheckCount,
                blogCreated: 0,
                plagarismChecked: 0
              });

              /// handle the usage
              await handleUsage(
                plan.blogCount,
                plan.plagarismCheckCount,
                plan.blogCount,
                plan.plagarismCheckCount,
                user?.id,
                'via plan'
              );

              return;
            }

            /// carry forward all the limits remainaing  till max cap of ROLL_OVER_LIMIT
            const rollOverLimit = Number(process.env.ROLL_OVER_LIMIT);
            /// Blog limit
            const currentBlogLimit = existingUsage.blogLimit - existingUsage.blogCreated;
            const carryForwardBlogs = currentBlogLimit >= rollOverLimit ? rollOverLimit : currentBlogLimit;
            const newBlogLimit = plan.blogCount + carryForwardBlogs;

            /// Plagarism Check limit
            const currentPlagarismCheckLimit = existingUsage.plagarismCheckLimit - existingUsage.plagarismChecked;
            const carryForwardPlagarismCheck =
              currentPlagarismCheckLimit >= rollOverLimit ? rollOverLimit : currentPlagarismCheckLimit;
            const newPlagarismCheckLimit = plan.plagarismCheckCount + carryForwardPlagarismCheck;

            await existingUsage.update({
              blogLimit: newBlogLimit,
              plagarismCheckLimit: newPlagarismCheckLimit,
              blogCreated: 0,
              plagarismChecked: 0
            });

            /// handle the usage
            await handleUsage(
              plan.blogCount,
              plan.plagarismCheckCount,
              newBlogLimit,
              newPlagarismCheckLimit,
              user?.id,
              'via plan'
            );
          }
        }
      } catch (error) {
        console.log(error);
        await sendErrorToDiscord(
          {
            error,
            methodName: 'invoice.payment_succeeded'
          },
          {
            id: user?.id,
            email: user?.email,
            developerError: 'Error in invoice payment succeeded'
          }
        );
      }

      break;
    }
    case 'setup_intent.succeeded': {
      const setupIntent = event.data.object;
      const customerId = setupIntent.customer;
      const paymentMethod = setupIntent.payment_method;
      let user;
      try {
        /// get the user details
        user = await db.user.findOne({
          where: {
            customerId
          }
        });

        // Set the first payment method as the default if it is the first card for a customer
        const customer = await stripe.customers.retrieve(customerId);

        if (!customer.invoice_settings.default_payment_method) {
          /// update the customer billing address from the payment method id
          const paymentMethodDetails = await stripe.paymentMethods.retrieve(paymentMethod);
          await stripe.customers.update(customerId, {
            invoice_settings: { default_payment_method: paymentMethod },
            address: {
              line1: paymentMethodDetails.billing_details.address.line1,
              line2: paymentMethodDetails.billing_details.address.line2,
              city: paymentMethodDetails.billing_details.address.city,
              state: paymentMethodDetails.billing_details.address.state,
              postal_code: paymentMethodDetails.billing_details.address.postal_code,
              country: paymentMethodDetails.billing_details.address.country
            }
          });
        }
      } catch (err) {
        console.log(err);
        await sendErrorToDiscord(
          {
            error: err,
            methodName: 'setup_intent.succeeded'
          },
          {
            id: user?.id,
            email: user?.email,
            developerError: 'Error in setup intent succeeded'
          }
        );
      }
    }
    default: {
      console.log(`Unhandled event type ${event.type}`);
    }
  }

  res.json({ received: true });
};
