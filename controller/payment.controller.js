import Razorpay from "razorpay";
import db from "../models/index.js";
import crypto from "crypto";
import axios from "axios";

// Initialize Razorpay instance
const instance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const subscribe = async (req, res) => {
  const { planId, userId } = req.body;

  try {
    // Find user using userId
    const user = await db.user.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    // Fetch plan details by planId
    const planDetail = await instance.plans.fetch(planId);

    if (!planDetail) {
      return res.status(400).json({ message: "Plan not found" });
    }

    // Check if the user already has a subscription

    const existingSubscription = await db.payment.findOne({
      where: {
        userId: userId,
        planId: planId,
      },
    });

    if (existingSubscription) {
      // check if this user has already an active subscription
      if (existingSubscription.status === "active") {
        return res.status(400).json({
          message: "You already have an active subscription",
        });
      }
      // if the user has an inactive subscription, then get the subscription id and send it to frontend
      else {
        return res.status(200).json({
          message: "You already have an inactive subscription",
          subscriptionId: existingSubscription.subscriptionId,
        });
      }
    } else {
      console.log("plan details", planDetail);
      // Create a new subscription if no existing subscription found
      const subscription = await instance.subscriptions.create({
        plan_id: planDetail.id,
        total_count: planDetail.period === "monthly" ? 12 : 1,
      });

      if (!subscription) {
        return res
          .status(500)
          .json({ message: "Failed to create subscription" });
      }

      // Create a new payment record in the database
      const payment = await db.payment.create({
        userId: userId,
        planId: planDetail.id,
        subscriptionId: subscription.id,
        status: subscription.status,
        startAt: subscription.start_at,
        endAt: subscription.end_at,
      });

      if (!payment) {
        return res
          .status(500)
          .json({ message: "Failed to save payment in database" });
      }

      return res.status(200).json({
        message: "Subscription created successfully",
        subscriptionId: subscription.id,
      });
    }
  } catch (error) {
    console.error("Error creating subscription:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

const paymentVerification = async (req, res) => {
  const {
    razorpay_signature,
    razorpay_payment_id,
    razorpay_subscription_id,
    userId,
  } = req.body;

  try {
    // Find user using userId
    const subscription = await db.payment.findOne({
      where: { userId: userId },
    });

    if (!subscription) {
      return res.status(400).json({ message: "User not found" });
    }

    // Find subscription id
    const subscriptionId = subscription.subscriptionId;

    if (!subscriptionId) {
      return res.status(400).json({ message: "Subscription not found" });
    }

    const generated_signature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_payment_id + "|" + razorpay_subscription_id, "utf-8")
      .digest("hex");

    const isAuthentic = generated_signature === razorpay_signature;

    if (!isAuthentic) {
      // return res.redirect(`${process.env.FRONTEND_URL}/paymentfail`);
      return res
        .status(400)
        .json({ message: "Payment Failed. Please, try again." });
    }

    return res.status(200).json({ message: "Payment Successfull" });
  } catch (error) {
    console.error("Error creating subscription:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

const verifySignature = (body, signature, secret) => {
  const shasum = crypto.createHmac("sha256", secret);
  shasum.update(JSON.stringify(body));
  const digest = shasum.digest("hex");
  return digest === signature;
};

// webhook call for getting account details and storing it on db
const webhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = req.headers["x-razorpay-signature"];

  if (!verifySignature(req.body, signature, secret)) {
    return res.status(400).json({ message: "Invalid signature" });
  }

  console.log("webhook runnning");

  const { event, payload } = req.body;
  try {
    switch (event) {
      case "subscription.activated":
      case "subscription.completed":
      case "subscription.cancelled":
        const subscriptionId = payload.subscription.entity.id;
        const subscription = await db.payment.findOne({
          where: { subscriptionId: subscriptionId },
        });

        console.log("llllllll", payload);

        if (subscription) {
          subscription.status = payload.subscription.entity.status;
          subscription.startAt = payload.subscription.entity.current_start;
          subscription.endAt = payload.subscription.entity.current_end;

          // if (event === "subscription.cancelled") {
          //   subscription.status = "cancelled"; // Set status to cancelled
          // }

          await subscription.save();
        }
        break;
      // Handle other events as needed

      default:
        break;
    }

    res.status(200).json({ message: "Webhook received successfully" });
  } catch (error) {
    console.error("Error processing webhook:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

const cancelSubscription = async (req, res) => {
  try {
    const subId = req.query.subId;

    console.log("subId", subId);

    const subscription = await db.payment.findOne({
      where: { subscriptionId: subId },
    });

    if (!subscription) {
      return res.status(404).json({ message: "Subscription not found" });
    }

    //     Use this parameter to cancel a Subscription at the end of a billing cycle. Possible values:
    // 0 (default): Cancel the subscription immediately.
    // 1: Cancel the subscription at the end of the current billing cycle.

    const cancelSubscription = await instance.subscriptions.cancel(subId, true);

    return res.status(200).json({
      message: "Subscription Cancelled Successfully",
    });
  } catch (error) {
    console.error("Error cancelling subscription:", error.response, error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const paymentController = {
  subscribe,
  paymentVerification,
  webhook,
  cancelSubscription,
};
