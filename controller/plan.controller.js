import Razorpay from "razorpay";
import db from "../models/index.js";

// Initialize Razorpay instance
const instance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const getPlanDetail = async (req, res) => {
  const userId = req.query.userId;

  // Find user using userId
  const plan = await db.payment.findOne({ where: { userId: userId } });

  if (!plan) {
    return res.status(404).json({ message: "Plan not found" });
  }

  if (plan.status === "active" || plan.status === "completed") {
    return res.status(200).json({
      message: "Plan already active",
      status: plan.status,
      planId: plan.planId,
      subscriptionId: plan.subscriptionId,
    });
  } else {
    return res.status(200).json({
      message: "Plan not active",
      status: plan.status,
      planId: plan.planId,
      subscriptionId: plan.subscriptionId,
    });
  }
};

const getPriceDetails = async (req, res) => {
  let allPlans = await db.plans.findAll();
  return res.status(200).json(allPlans);
};

export const planController = {
  // getPlanDetail,
  // getPriceDetails,
};
