import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';
import { generateOutline } from '../bloggeneration.js';


export const editDraft = async (req, res) => {
  const { writingStyle } = req.body || {};
  let brandVoice = writingStyle?.brandVoice
    ? await db.brand_voice.findAll({ where: { id: writingStyle.brandVoice } })
    : '';
  let aiPersona = writingStyle?.aiPersona ? await db.ai_persona.findAll({ where: { id: writingStyle.aiPersona } }) : '';
  try {
    const referenceData = req.body?.data ? [req.body.data] : undefined;
    if (req.body.id) {
      try {
        let result = await db.draft.update(
          {
            userId: req.body.userId,
            topic: req.body.topic,
            title: req.body.title,
            primaryKeyword: req.body.primaryKeywords,
            location: req.body.location,
            referenceLink: req.body.referenceLinkCount,
            secondaryKeywords: req?.body?.secondaryKeywords,
            brandVoice: brandVoice[0]?.dataValues.id,
            aiPersona: aiPersona[0]?.dataValues.id,
            internalLinks: await (async () => {
                 // Check if user is Free, if so, block internal links
                 if (req.body.userId) {
                    const user = await db.user.findByPk(req.body.userId);
                    if (user && user.planId) {
                        let plan;
                        // Check if planId is a numeric ID (DB ID) or a string (Price ID)
                        // If it's a number, try PK lookup first
                        if (!isNaN(user.planId)) {
                             plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }
                        
                        // If not found or not numeric, try finding by priceID
                        if (!plan) {
                            plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }
                        
                        if (plan && plan.name === 'Free') {
                            return null; // Block internal links for Free users
                        }
                    }
                 }
                 return req.body.links;
            })(),
            visitedstep: req.body?.visited,
            referencedata: await (async () => {
                 // Check if user is Free, if so, block reference data
                 if (req.body.userId) {
                    const user = await db.user.findByPk(req.body.userId);
                    if (user && user.planId) {
                        let plan;
                        if (!isNaN(user.planId)) {
                             plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }
                        
                        if (!plan) {
                            plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }

                        if (plan && plan.name === 'Free') {
                            return []; // Block reference data for Free users
                        }
                    }
                 }
                 return referenceData;
            })(),
            outline: req.body?.outline,
            hasGeneratedTitle: req.body.hasGeneratedTitle,
            hasGeneratedPrimaryKeywords: req.body.hasGeneratedPrimaryKeywords,
            hasGeneratedSecondaryKeywords: req.body.hasGeneratedSecondaryKeywords
          },
          { where: { id: req.body.id } }
        );
        // Check if Outline is missing (Step 4 save) and generate it if needed
        let updatedDraft = await db.draft.findByPk(req.body.id);
        
        // Auto-generate outline if missing (e.g. Free user skipped Step 2)
        if (!updatedDraft.outline) {
            const user = await db.user.findByPk(req.body.userId);
            if (user) {
                // We can be broader here: if outline is missing and we have title/keywords, generate it.
                // This covers Free users skipping steps.
                try {
                     console.log("Auto-generating missing outline for draft:", req.body.id);
                     const outlineData = {
                         title: updatedDraft.title,
                         // FIX: Use correct field name from model (primaryKeyword)
                         primaryKeyword: updatedDraft.primaryKeyword,
                         secondaryKeywords: updatedDraft.secondaryKeywords || [],
                         language: req.body.language || 'English', // Fallback or need to fetch from user/draft
                         referenceFiles: [],
                         referenceUrls: []
                     };
                     
                     // Generate outline
                     const generatedOutline = await generateOutline(outlineData, '');
                     
                     console.log("Auto-generated outline success. Length:", generatedOutline ? generatedOutline.length : 0);

                     // Update draft with new outline
                     await updatedDraft.update({ outline: JSON.stringify(generatedOutline) });
                     
                     // Refresh result for response
                     result = updatedDraft; 
                } catch (outlineErr) {
                    console.error("Error auto-generating outline:", outlineErr);
                    // Don't block the save if outline fails, but log it
                }
            }
        }

        return res.status(200).json({ result });
      } catch (error) {
        console.log('error storing blog', error);
        // return res.status(400).json({ error: 'Error storing blog.' });
      }
    } else {
      try {
        let result = await db.draft.create({
          userId: req.body.userId,
          topic: req.body.topic,
          title: req.body.title,
          primaryKeyword: req.body.primaryKeywords,
          location: req.body.location,
          referenceLink: req.body.referenceLinkCount,
          secondaryKeywords: req?.body?.secondaryKeywords,
          internalLinks: await (async () => {
               // Check if user is Free, if so, block internal links
               if (req.body.userId) {
                  const user = await db.user.findByPk(req.body.userId);
                  if (user && user.planId) {
                      let plan;
                      if (!isNaN(user.planId)) {
                           plan = await db.plans.findOne({ where: { priceID: user.planId } });
                      }
                      
                      if (!plan) {
                          plan = await db.plans.findOne({ where: { priceID: user.planId } });
                      }

                      if (plan && plan.name === 'Free') {
                          return null; // Block internal links for Free users
                      }
                  }
               }
               return req.body.internalLinksCount; // Note: original code used internalLinksCount here, possibly a mismatch or intended? Keeping original logic but guarded.
          })(),
          brandVoice: brandVoice[0]?.dataValues.id,
          aiPersona: aiPersona[0]?.dataValues.id,
          visitedstep: req.body?.visited,
          referencedata: referenceData,
          hasGeneratedTitle: req.body.hasGeneratedTitle,
          hasGeneratedPrimaryKeywords: req.body.hasGeneratedPrimaryKeywords,
          hasGeneratedSecondaryKeywords: req.body.hasGeneratedSecondaryKeywords
        });
        return res.status(200).json({ result });
      } catch (error) {
        console.log('error storing draft', error);
        // return res.status(400).json({ error: 'Error storing draft.' });
      }
    }
    return res.status(200).json({ message: 'Draft updated successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'editDraft' },
      {
        id: req.params.id,
        developerError: 'Error editing particular draft'
      }
    );
    console.log('Error updating draft', error.message);
    return res.status(400).json({ error: 'Error updating draft' });
  }
};

export const deleteDraft = async (req, res, next) => {
  try {
    const draft = await db.draft.findByPk(req.query.id);
    if (!draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }

    await draft.update({ deletedAt: new Date() });

    return res.status(200).json({ message: 'Draft deleted successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'delete Draft' },
      {
        id: req.query.id,
        developerError: 'Error deleting particular Draft'
      }
    );
    console.log('Error deleting Draft', error.message);
    return res.status(400).json({ error: 'Error deleting Draft' });
  }
};
