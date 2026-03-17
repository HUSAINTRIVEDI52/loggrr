import fetch from 'node-fetch';
import { countryData } from './constants.js';
import { config } from 'dotenv';
import { readToken, writeToken } from './testToken.js';
import { sendErrorToDiscord } from './middleware/discord-error-handler.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import crypto from 'crypto';
import db from './models/index.js';

config();

const CACHE_DURATION_DAYS = 30;

// Helper: Generate MD5 Cache Key
function generateCacheKey(topic, location) {
  const normalized = `${topic.toLowerCase().trim()}_${location ? location.toUpperCase() : 'US'}`;
  return crypto.createHash('md5').update(normalized).digest('hex');
}

// Helper: Delay
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Helper: Get Google Ads Access Token (with refresh logic)
async function getAccessToken() {
  let token = await readToken();
  if (!token) {
    token = await refreshAccessToken();
    await writeToken(token);
  }
  return token;
}

export async function refreshAccessToken() {
  const url = 'https://oauth2.googleapis.com/token';
  const body = {
    client_id: process.env.CLIENT_ID,
    client_secret: process.env.CLIENT_SECRET,
    refresh_token: process.env.REFRESH_TOKEN,
    grant_type: 'refresh_token'
  };
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Connection: 'keep-alive'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();
    return data.access_token;
  } catch (error) {
    console.error('Error refreshing access token:', error);
    throw error;
  }
}

// Helper: Fetch Keyword Ideas from Google Ads (Handles token refresh and batches)
async function fetchKeywordIdeas(seeds, geoIds) {
  let accessToken = await getAccessToken();
  const url = `https://googleads.googleapis.com/v21/customers/${process.env.CUSTOMER_ID}:generateKeywordIdeas`;
  const keywordPlanNetwork = 'GOOGLE_SEARCH_AND_PARTNERS';
  
  // Prepare GeoTargetConstants
  const geoTargetConstants = (geoIds || []).map((x) => `geoTargetConstants/${x}`);

  const body = {
    customerId: process.env.CUSTOMER_ID,
    includeAdultKeywords: false,
    keywordPlanNetwork: keywordPlanNetwork,
    keywordSeed: {
      keywords: seeds // API accepts array
    },
    geoTargetConstants: geoTargetConstants.length > 0 ? geoTargetConstants : undefined,
    pageSize: 50
  };

  const makeRequest = async (token) => {
    return fetch(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'developer-token': process.env.DEVELOPER_TOKEN,
          Connection: 'keep-alive',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body),
        timeout: 10000
      }
    );
  };

  let response = await makeRequest(accessToken);

  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken();
    await writeToken(newAccessToken);
    response = await makeRequest(newAccessToken);
  }

  if (!response.ok) {
     // If rate limited, wait and retry once? For now just throw/return empty
     const errorText = await response.text();
     if(errorText.includes('RESOURCE_EXHAUSTED')) {
         await delay(5000);
         // Recursion or retry logic could go here, but keep simple for now
     }
     throw new Error(`Google Ads API fetching failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  const results = data.results || [];
  
  return results.map(idea => ({
    text: idea.text,
    volume: idea.keywordIdeaMetrics?.avgMonthlySearches ? Number(idea.keywordIdeaMetrics.avgMonthlySearches) : 0,
    difficulty: mapCompetitionToScore(idea.keywordIdeaMetrics?.competition),
    cpc: idea.keywordIdeaMetrics?.averageCpcMicros ? Number(idea.keywordIdeaMetrics.averageCpcMicros) / 1000000 : 0
  }));
}

function mapCompetitionToScore(competition) {
    if (competition === 'LOW' || competition === 1) return 0.2;
    if (competition === 'MEDIUM' || competition === 2) return 0.5;
    if (competition === 'HIGH' || competition === 3) return 0.8;
    return 0.5; // Default
}

// Helper: Extract Seeds (Logic ported from Service)
function extractSeeds(topic, maxSeeds = 8) {
    const cleanTopic = topic.toLowerCase().trim();
    const words = cleanTopic.split(/\W+/).filter(w => w.length >= 2);
    if (words.length === 0) return [cleanTopic];

    const seeds = [];
    const seen = new Set();
    const addSeed = (s) => {
        const n = s.toLowerCase().trim();
        if (n && !seen.has(n) && n.length >= 3 && n.length <= 40) {
            seeds.push(n);
            seen.add(n);
            return true;
        }
        return false;
    };

    // 1. Full topic
    if (cleanTopic.length <= 25) addSeed(cleanTopic);

    // 2. Core Entities (Basic extraction without AI for this step to keep it fast, or could use Gemini if needed)
    // Using simple heuristic from the reference
    const meaningfulWords = words.filter(w => !['the', 'and', 'for', 'with', 'to', 'in', 'of'].includes(w));
    if (meaningfulWords.length >= 2) {
        for (let i = 0; i < meaningfulWords.length - 1; i++) {
             addSeed(`${meaningfulWords[i]} ${meaningfulWords[i+1]}`);
        }
    }
    
    // 3. Modifiers
    const modifiers = ['best', 'top', 'guide'];
    for (const mod of modifiers) {
        if (cleanTopic.length < 20) addSeed(`${mod} ${cleanTopic}`);
    }

    return seeds.slice(0, maxSeeds);
}

// Helper: Classify Intent
function classifyIntent(keyword) {
    const kw = keyword.toLowerCase();
    if (['buy', 'price', 'cost', 'hire', 'quote'].some(t => kw.includes(t))) return 'transactional';
    if (['best', 'review', 'vs', 'top', 'compare'].some(t => kw.includes(t))) return 'commercial';
    if (['login', 'app', 'portal'].some(t => kw.includes(t))) return 'navigational';
    return 'informational'; // Default
}

// Helper: AI Semantic Validation
async function validateCandidateRelevance(candidates, topic) {
    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            console.warn('GEMINI_API_KEY is missing. Skipping AI validation.');
            return candidates;
        }
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

        const keywordsList = candidates.map(c => c.text).join('\n');
        const prompt = `
        TASK: Filter keywords for relevance to the User's Topic.
        USER TOPIC: "${topic}"
        KEYWORDS:
        ${keywordsList}
        
        INSTRUCTIONS:
        Return valid JSON array of strings containing ONLY semantically RELEVANT keywords.
        Discard generic or irrelevant ones.
        `;
        
        const result = await model.generateContent(prompt);
        const responseText = result.response.text();
        const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
        const relevantTexts = JSON.parse(cleanJson);
        
        if (Array.isArray(relevantTexts)) {
            return candidates.filter(c => relevantTexts.includes(c.text));
        }
        return candidates;
    } catch (e) {
        console.error('Gemini validation failed, returning all candidates', e);
        return candidates;
    }
}

// Helper: Calculate Score
function calculateScore(keyword, volumeBonus = 0) {
    // Base Score: Volume (70%), Reciprocal Difficulty (20%), Relevance (10% - assumed 1 for valid)
    const normalizedVolume = Math.min(keyword.volume / 1000, 1); // Cap at 1000 for normalization
    const difficultyScore = 1 - keyword.difficulty;
    
    let score = (normalizedVolume * 0.7) + (difficultyScore * 0.2) + 0.1;
    
    // Volume Bonus
    if (keyword.volume > 5000) score += 0.3;
    else if (keyword.volume > 1000) score += 0.2;

    // Intent Multiplier
    const intent = classifyIntent(keyword.text);
    if (intent === 'transactional') score *= 1.3;
    else if (intent === 'commercial') score *= 1.2;

    return score;
}

// Main Exported Function
export async function googleKeywords(req, res) {
  let keyword = req?.body?.keyword;
  let countries = req?.body?.country ? req?.body?.country.split(',') : ['United States'];
  let draftId = req?.body?.draftId;
  let userId = req?.user?.id || req?.body?.userId;
  let type = req?.body?.type || 'primary'; // 'primary' or 'secondary'

  if (!keyword) return res.status(400).json({ error: 'Keyword is required' });

    // Usage Limit Check for Free Plan
    if (draftId && userId) {
       try {
           const user = await db.user.findByPk(userId);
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
                
                if (type === 'secondary') {
                    if (draft && draft.hasGeneratedSecondaryKeywords) {
                        return res.status(403).json({ 
                          error: "You have already used the Secondary Keywords tool for this blog. Upgrade to Premium for unlimited usage.",
                          upgradeRequired: true
                        });
                     }
                } else {
                    // Default to primary
                    if (draft && draft.hasGeneratedPrimaryKeywords) {
                        return res.status(403).json({ 
                          error: "You have already used the Primary Research tool for this blog. Upgrade to Premium for unlimited usage.",
                          upgradeRequired: true
                        });
                     }
                }
             }
           }
       } catch (err) {
           console.error("Error checking usage limit:", err);
       }
    }

  // Resolve Geo IDs
  let geoIds = [];
  try {
      geoIds = countries.map((country) => {
        const found = countryData.find((item) => item.name.trim().toLowerCase() === country.trim().toLowerCase());
        return found ? found.geoID : 2840; // Default to US (2840) if not found
      });
  } catch (e) {
      geoIds = [2840];
  }

  // 1. Check Cache
  const locationKey = countries.join(',');
  const cacheKey = generateCacheKey(keyword, locationKey);
  
  try {
      const cached = await db.keyword_cache.findOne({ where: { cacheKey } });
      if (cached && Number(cached.expiresAt) > Date.now()) {
        // Even if cached, we need to update usage for free users if this is their first time
        // But to avoid double counting if they just hit cache, we should still check/update logic.
        // However, standard flow is: if they are blocked, they don't get here.
        // If they are not blocked, they get data (cached or fresh) and we update flag.
        
          // Update usage flag if successful (only for Free users with draftId)
            if (draftId && userId) {
                try {
                    const user = await db.user.findByPk(userId);
                    if (user) {
                        let plan;
                        if (!isNaN(user.planId)) {
                          plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }
                        if (!plan) {
                          plan = await db.plans.findOne({ where: { priceID: user.planId } });
                        }
                        if (plan && plan.name === 'Free') {
                            if (type === 'secondary') {
                                await db.draft.update(
                                    { hasGeneratedSecondaryKeywords: true },
                                    { where: { id: draftId } }
                                );
                            } else {
                                await db.draft.update(
                                    { hasGeneratedPrimaryKeywords: true },
                                    { where: { id: draftId } }
                                );
                            }
                        }
                    }
                } catch (err) {
                    console.error("Error updating usage flag:", err);
                }
            }
          return res.status(200).json(cached.result);
      }
  } catch (dbError) {
      console.error('Cache read error (ignoring):', dbError);
  }

  try {
      // 2. Expand Seeds
      // For now, simpler seed expansion + manual keyword
      const seeds = extractSeeds(keyword);
      console.log(`Researching "${keyword}" with seeds: ${seeds.join(', ')}`);

      // 3. Fetch Data (Batch Process)
      let allKeywords = [];
      const BATCH_SIZE = 20;
      
      for (let i = 0; i < seeds.length; i += BATCH_SIZE) {
          const chunk = seeds.slice(i, i + BATCH_SIZE);
          try {
              const chunkResults = await fetchKeywordIdeas(chunk, geoIds);
              allKeywords = allKeywords.concat(chunkResults);
              await delay(200); // Friendly delay
          } catch (e) {
              console.error(`Batch failed for ${chunk}`, e);
          }
      }
      
      if (allKeywords.length === 0) {
           // Fallback needed? Or just return error
           return res.status(400).json({ error: 'No keywords found via Google API' });
      }

      // Deduplicate by text (keep highest volume)
      const uniqueMap = new Map();
      for (const k of allKeywords) {
          if (!uniqueMap.has(k.text) || k.volume > uniqueMap.get(k.text).volume) {
              uniqueMap.set(k.text, k);
          }
      }
      let candidates = Array.from(uniqueMap.values());

      // 4. AI Filtration
      candidates = await validateCandidateRelevance(candidates, keyword);

      // 5. Scoring & Categorization
      candidates = candidates.map(k => {
          const intent = classifyIntent(k.text);
          const score = calculateScore({ ...k, intent_type: intent });
          return { ...k, intent, score };
      });

      // Sort by score
      candidates.sort((a, b) => b.score - a.score);

      // 6. Construct Result
      const primary = candidates[0];
      // Include the primary candidate in the options list so the user can select it or others
      const topCandidates = candidates.slice(0, 20);

      const result = {
          primary_keyword: primary ? primary.text : keyword,
          candidates: topCandidates,
          primary_metrics: primary,
          semantic_analysis: {
              intent_distribution: candidates.slice(0, 50).reduce((acc, k) => {
                  acc[k.intent] = (acc[k.intent] || 0) + 1;
                  return acc;
              }, {})
          },
          reasoning: primary ? `Selected "${primary.text}" due to high score (${primary.score.toFixed(2)}). Volume: ${primary.volume}, Difficulty: ${primary.difficulty}` : 'No primary keyword found.'
      };

      // 7. Cache Result
      try {
          await db.keyword_cache.upsert({
              cacheKey,
              topic: keyword,
              location: locationKey,
              result: result,
              timestamp: Date.now(),
              expiresAt: Date.now() + (CACHE_DURATION_DAYS * 24 * 60 * 60 * 1000)
          });
      } catch (cacheErr) {
          console.error('Cache write failed:', cacheErr);
      }

    // Update usage flag if successful (only for Free users with draftId)
    if (draftId && userId) {
        try {
            const user = await db.user.findByPk(userId);
            if (user) {
                let plan;
                if (!isNaN(user.planId)) {
                  plan = await db.plans.findOne({ where: { priceID: user.planId } });
                }
                if (!plan) {
                  plan = await db.plans.findOne({ where: { priceID: user.planId } });
                }
                if (plan && plan.name === 'Free') {
                     if (type === 'secondary') {
                        await db.draft.update(
                            { hasGeneratedSecondaryKeywords: true },
                            { where: { id: draftId } }
                        );
                    } else {
                        await db.draft.update(
                            { hasGeneratedPrimaryKeywords: true },
                            { where: { id: draftId } }
                        );
                    }
                }
            }
        } catch (err) {
            console.error("Error updating usage flag:", err);
        }
    }

      return res.status(200).json(result);

  } catch (error) {
      await sendErrorToDiscord(
        { error: error, methodName: 'googleKeywords' },
        { developerError: 'Error in keyword research flow' }
      );
      return res.status(500).json({ error: 'Internal Server Error processing keywords' });
  }
}

