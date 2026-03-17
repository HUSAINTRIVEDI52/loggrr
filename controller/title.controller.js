import { config } from "dotenv";
import { sendErrorToDiscord } from "../middleware/discord-error-handler.js";
import db from '../models/index.js'; // Import db
config();
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAIKEY });

export const titleGenerator = async (req, res, next) => {
  try {
    const { topic, primaryKeyword, draftId, userId } = req.body;
    if (!topic || !primaryKeyword) {
      return res
        .status(400)
        .json({ error: "Topic and primary keyword is required" });
    }

    // Usage Limit Check for Free Plan
    if (draftId) {
       const user = await db.user.findByPk(req.user.id || userId);
       
       if (user) {
         let plan;
         if (!isNaN(user.planId)) {
           plan = await db.plans.findOne({ where: { priceID: user.planId } });
         }
         if (!plan) {
           plan = await db.plans.findOne({ where: { priceID: user.planId } });
         }
         
         if (plan && plan.name === 'Free') {
            const draft = await db.draft.findByPk(draftId);
            
            if (draft && draft.hasGeneratedTitle) {
               return res.status(403).json({ 
                 error: "You have already used the Title Generation tool for this blog. Upgrade to Premium for unlimited usage.",
                 upgradeRequired: true
               });
            }
         }
       }
    }

    const completion = await openai.chat.completions.create({
      messages: [
        {
          role: "system",
          content: `Generate 5 creative and catchy blog title ideas based on the following topic: ${topic}.
           Make them unique, informative, and attention-grabbing.\n

           Important note
          1 Make sure the titles are SEO friendly.\n
          2 Try to use the primary keyword: ${primaryKeyword} in the title.\n
          3 strictly provide titles only, no meed to provide description or anything else and make sure do not write numbers in title.\n
          4 strictly Donot prefix titles with hyphen 
           
           `,
        },
      ],
      model: "gpt-4o",
    });
    const titleOptions = completion.choices[0].message.content.split("\n");

    // Update usage flag if successful (only for Free users with draftId)
    if (draftId) {
        const user = await db.user.findByPk(req.user.id || userId);
        if (user) {
             let plan;
             if (!isNaN(user.planId)) {
               plan = await db.plans.findOne({ where: { priceID: user.planId } });
             }
             if (!plan) {
               plan = await db.plans.findOne({ where: { priceID: user.planId } });
             }
             if (plan && plan.name === 'Free') {
                 await db.draft.update(
                     { hasGeneratedTitle: true },
                     { where: { id: draftId } }
                 );
             }
        }
    }

    return res.status(200).json({ title: titleOptions });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error: error,
        methodName: "titleGenerator",
      },
      {
        developerError: `Error generating blog title for topic ${req.body.topic} and primary keyword ${req.body.primaryKeyword}`,
      }
    );
    return res.status(400).json({ error: "Error generating blog title." });
  }
};
export const titleController = {
  titleGenerator: titleGenerator,
};
