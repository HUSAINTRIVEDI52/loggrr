import { Pinecone } from '@pinecone-database/pinecone';
import { PDFLoader } from 'langchain/document_loaders/fs/pdf';
import { DocxLoader } from 'langchain/document_loaders/fs/docx';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import fs from 'fs';
import { OpenAIEmbeddings } from '@langchain/openai';
import OpenAI from 'openai';
import { PineconeStore } from '@langchain/pinecone';
import { chromium } from 'playwright';
import { config } from 'dotenv';
import db from './models/index.js';
import { GenerateContentResponse, GoogleGenAI } from '@google/genai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import Anthropic from '@anthropic-ai/sdk';
import nodemailer from 'nodemailer';
import { sendErrorToDiscord } from './middleware/discord-error-handler.js';
import sgMail from '@sendgrid/mail';
import { addTagToContact, removeTagFromContact } from './controller/campaign.controller.js';
import { addCustomerToList, assignTagToContact, listSubscribe } from './controller/zoho-campaign.controller.js';
import { titleSuggestion } from './helpers/handleLLM.js';

sgMail.setApiKey(process.env.SENDGRID_API_KEY);
config();

const openai = new OpenAI({ apiKey: process.env.OPENAIKEY });
const pinecone = new Pinecone({ apiKey: process.env.PINECONE_KEY });
const pineconeIndex = pinecone.Index(process.env.PINECONE_INDEX);

export let scrappedTexts = [];

// Define functions for handling different file types

//----For handling docx
export async function handleDocx(filePath, namespace) {
  try {
    const loader = new DocxLoader(filePath);

    const docs = await loader.load();

    /* Additional steps : Split text into chunks with any TextSplitter. You can then use it as context or save it to memory afterwards. */
    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200
    });

    const splitDocs = await textSplitter.splitDocuments(docs);

    await PineconeStore.fromDocuments(splitDocs, new OpenAIEmbeddings({ apiKey: process.env.OPENAIKEY }), {
      pineconeIndex,
      namespace
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: 'handleDocx'
      },
      {
        developerError: 'Error loading docx'
      }
    );
  }
}
//----For handling pdf
export async function handlePdf(filePath, namespace) {
  try {
    const loader = new PDFLoader(filePath, {
      splitPages: false
    });

    const docs = await loader.load();
    /* Additional steps : Split text into chunks with any TextSplitter. You can then use it as context or save it to memory afterwards. */
    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200
    });

    const splitDocs = await textSplitter.splitDocuments(docs);

    await PineconeStore.fromDocuments(splitDocs, new OpenAIEmbeddings({ apiKey: process.env.OPENAIKEY }), {
      pineconeIndex,
      namespace
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: 'handlePdf'
      },
      {
        developerError: 'Error loading pdf'
      }
    );
  }
}

//---- Function for emptying scrappedurl on page refresh
export async function emptyScrappedTexts(req, res) {
  scrappedTexts = [];
  res.status(200).json({
    message: 'Scrapped texts have been emptied successfully'
  });
}

//----- Function for deleting single scrapped content
export async function deleteSingleUrl(req, res) {
  const deleteIndex = req.query.id - 1;
  scrappedTexts.splice(deleteIndex, 1);

  return res.status(200).json({ message: 'Url removed successfully.' });
}

//------ For handling scrapping texts
export async function handleScrapping(namespace) {
  try {
    /* Additional steps : Split text into chunks with any TextSplitter. You can then use it as context or save it to memory afterwards. */
    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200
    });

    const splitDocs = await textSplitter.createDocuments(scrappedTexts);

    await PineconeStore.fromDocuments(splitDocs, new OpenAIEmbeddings({ apiKey: process.env.OPENAIKEY }), {
      pineconeIndex,
      namespace
    });
  } catch (error) {
    await sendErrorToDiscord(
      {
        error,
        methodName: 'handleScrapping'
      },
      {
        developerError: 'Error handling scrapping'
      }
    );
  }
}

//clean text content function
function cleanUpTextContent(text) {
  // Remove extra whitespace and irrelevant text using regular expressions
  const cleanedText = text.replace(/\s+/g, ' ').trim(); // Replace multiple spaces with a single space and trim
  return cleanedText;
}

//This code is for web scraping
export async function scrapper(req, res) {
  try {
    const draftId = req.body.draftId;
    const userId = req.body.userId || req.user?.id;

    // Usage Limit Check for Free Plan
    if (draftId && userId) {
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
          if (draft && draft.hasGeneratedSecondaryKeywords) {
             return res.status(403).json({ 
               error: "You have already used the Secondary Research tool for this blog. Upgrade to Premium for unlimited usage.",
               upgradeRequired: true
             });
          }
        }
      }
    }

    let baseurl = req.body.baseurl;
    const language = req.body.language || 'en'; // Get language from request

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(baseurl, {
        waitUntil: 'domcontentloaded',
        timeout: 25000
      });
    } catch (error) {
      console.log('Page load timed out, attempting partial scraping.');
    }
    const content = await page.innerText('body');
    page.setDefaultNavigationTimeout(2000);
    //Now clean text content
    console.log(content);
    const cleanedText = cleanUpTextContent(content);
    
    // Use new language counter
    const { countContent } = await import('./helpers/languageCounter.js');
    const counts = countContent(cleanedText, language);

    scrappedTexts.push(cleanedText);

    await page.close();
    await context.close();
    await browser.close();
    
    let result = { 
      baseurl, 
      words: counts.words,
      characters: counts.characters,
      displayValue: counts.displayValue,
      displayLabel: counts.displayLabel,
      primaryMetric: counts.primaryMetric
    };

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
                     await db.draft.update(
                         { hasGeneratedSecondaryKeywords: true },
                         { where: { id: draftId } }
                     );
                 }
            }
        } catch (err) {
            console.error("Error updating usage flag:", err);
        }
    }

    res.status(200).json({ text: result });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'scrapper' },
      {
        developerError: 'Error scrapping url'
      }
    );
    res.status(400).json({ error: error.message });
  }
}

//This code is for vectorization
export async function vectorization(req, res) {
  try {
    const namespace = req.params.uniqueId || req.body.uniqueId;
    const userId = req.body.userId || req.userId;

    const filesData = req.files ? req.files : {};
    
    // Check user's plan for file upload limits
    if (userId && Object.keys(filesData).length > 0) {
      const user = await db.user.findOne({ where: { id: userId } });
      
      if (user && user.planId) {
        let plan;
        if (!isNaN(user.planId)) {
          plan = await db.plans.findOne({ where: { priceID: user.planId } });
        }
        if (!plan) {
          plan = await db.plans.findOne({ where: { priceID: user.planId } });
        }
        
        if (plan) {
          const fileLimit = plan.fileCount || 0;
          const uploadedFilesCount = Object.keys(filesData).length;
          
          if (uploadedFilesCount > fileLimit) {
            // Clean up uploaded files before returning error
            await deleteUploadedFiles(filesData);
            
            return res.status(403).json({ 
              error: fileLimit === 0 
                ? `File upload not available on ${plan.name} plan. Upgrade to unlock this feature.`
                : `You can upload up to ${fileLimit} files on ${plan.name} plan. You attempted to upload ${uploadedFilesCount} files.`,
              limit: fileLimit,
              planName: plan.name,
              upgradeRequired: true
            });
          }
        }
      }
    }

    const stats = await pineconeIndex.describeIndexStats();
    const vc = stats.namespaces[namespace] ?? 0;
    if (vc != 0) {
      await pineconeIndex.namespace(namespace).deleteAll();
    }

    for (const fileList of Object.values(filesData)) {
      for (const file of fileList) {
        const fileExtension = await file.originalname.split('.').pop().toLowerCase();
        switch (fileExtension) {
          case 'docx':
            await handleDocx(file.path, namespace);
            break;
          case 'pdf':
            await handlePdf(file.path, namespace);
            break;
          default:
            console.log('Unsupported file extension:', fileExtension);
            break;
        }
      }
    }

    if (scrappedTexts.length > 0) {
      handleScrapping(namespace);
    }
    return res.status(200).json({ text: 'yes' });
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      { error, methodName: 'vectorization' },
      {
        developerError: 'Error performing vectorization'
      }
    );
    return res.status(400).json({ error: 'Error uploading files..' });
  } finally {
    // Delete all files from req.files // Call the new function to delete files
    await deleteUploadedFiles(req.files);
  }
}
// New function to delete uploaded files
export async function deleteUploadedFiles(filesData) {
  Object.values(filesData).forEach((fileArray) => {
    fileArray.forEach((file) => {
      if (file && file.path) {
        try {
          fs.unlinkSync(file.path);
        } catch (err) {
          console.error('Error deleting file:', err);
        }
      }
    });
  });
}

// Function to validate if reference materials (files and URLs) are relevant to the title and keywords
async function validateReferenceMaterialRelevance({ title, primaryKeywords, referenceUrls = [], referenceFiles = [] }) {
  try {
    // If no reference materials provided, skip validation
    if (referenceUrls.length === 0 && referenceFiles.length === 0) {
      return {
        isRelevant: true,
        message: 'No reference materials to validate'
      };
    }

    // Prepare the data for validation
    const urlsList = referenceUrls.map((url) => `- ${url}`).join('\n');
    const filesList = referenceFiles.map((file) => `- ${file.name} (${file.type})`).join('\n');

    // Create validation prompt
    const validationPrompt = `You are an expert content analyst. Your task is to determine if the provided reference materials (files and URLs) are relevant to the given blog title and primary keywords.

**Blog Title:** ${title}
**Primary Keywords:** ${primaryKeywords}

**Reference URLs:**
${urlsList || 'None provided'}

**Reference Files:**
${filesList || 'None provided'}

**Task:**
Analyze whether these reference materials are relevant and useful for creating a blog post about the given title and keywords.

**Instructions:**
1. Consider if the file names and URLs suggest content that would be useful for the blog topic
2. Check if there's a clear connection between the reference materials and the blog subject
3. Be reasonably lenient - if the connection is plausible or indirect but still useful, consider it relevant
4. Only mark as irrelevant if the materials are clearly off-topic or unrelated

**Response Format (JSON only):**
{
  "isRelevant": true/false,
  "confidence": "high/medium/low",
  "reasoning": "Brief explanation of your decision",
  "irrelevantItems": ["list of specific items that are not relevant, if any"]
}

Respond only with valid JSON, no additional text.`;

    // Use Gemini Flash for fast validation
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash'
    });

    const validationResponse = await model.generateContent({
      contents: [
        {
          role: 'user',
          parts: [{ text: validationPrompt }]
        }
      ]
    });

    const responseText = validationResponse.response.text();

    // Parse the JSON response
    let validationData;
    try {
      // Remove markdown code blocks if present
      const cleanedResponse = responseText
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();
      validationData = JSON.parse(cleanedResponse);
    } catch (parseError) {
      console.error('Error parsing validation response:', parseError);
      // If parsing fails, assume relevant to not block the flow
      return {
        isRelevant: true,
        message: 'Validation parsing failed, proceeding with materials'
      };
    }

    // Return validation result
    if (validationData.isRelevant) {
      return {
        isRelevant: true,
        message: 'Reference materials are relevant',
        confidence: validationData.confidence
      };
    } else {
      return {
        isRelevant: false,
        message: `Reference materials are not relevant to the blog topic: ${validationData.reasoning}`,
        details: {
          reasoning: validationData.reasoning,
          irrelevantItems: validationData.irrelevantItems || [],
          confidence: validationData.confidence
        }
      };
    }
  } catch (error) {
    console.error('Error in validateReferenceMaterialRelevance:', error);
    await sendErrorToDiscord(
      { error, methodName: 'validateReferenceMaterialRelevance' },
      {
        developerError: 'Error validating reference material relevance'
      }
    );

    // In case of error, allow the flow to continue rather than blocking
    return {
      isRelevant: true,
      message: 'Validation error occurred, proceeding with materials'
    };
  }
}

//This code is for generating structure of blog
export async function generateBlogStructure(req, res) {
  console.log("DIAGNOSTIC: generateBlogStructure called with user planId:", req.body?.planId);
  try {
    const {
      title = '',
      uniqueIdentifier = '',
      language = '',
      primaryKeywords = '',
      feedback = '',
      categories = '',
      temp = false,
      userConfirmed = false
    } = req.body || {};

    // Parse reference URLs from either `referenceUrls` or legacy `urls` (can be JSON string in multipart)
    let parsedReferenceUrls = [];
    const rawUrls = req.body?.referenceUrls ?? req.body?.urls ?? [];
    if (Array.isArray(rawUrls)) {
      parsedReferenceUrls = rawUrls;
    } else if (typeof rawUrls === 'string' && rawUrls.trim().length > 0) {
      try {
        const maybeArray = JSON.parse(rawUrls);
        parsedReferenceUrls = Array.isArray(maybeArray) ? maybeArray : [];
      } catch (_) {
        parsedReferenceUrls = [];
      }
    }

    // Collect uploaded files metadata from req.files (multipart form-data)
    const collectedReferenceFiles = [];
    if (req.files && typeof req.files === 'object') {
      for (const fileList of Object.values(req.files)) {
        for (const file of fileList) {
          if (file) {
            collectedReferenceFiles.push({
              name: file.originalname,
              type: file.mimetype,
              id: file.filename || file.fieldname || file.originalname
            });
          }
        }
      }
    }

    // Check user's plan for file and URL upload limits
  
    const userId = req.body?.uniqueIdentifier;
    
    if (userId && (collectedReferenceFiles.length > 0 || parsedReferenceUrls.length > 0)) {
      const user = await db.user.findOne({ where: { id: userId } });
      
      if (user && user.planId) {
        let plan;
        if (!isNaN(user.planId)) {
          plan = await db.plans.findOne({ where: { priceID: user.planId } });
        }
        if (!plan) {
          plan = await db.plans.findOne({ where: { priceID: user.planId } });
        }
        
        if (plan) {
          const fileLimit = plan.fileCount || 0;
          const linkLimit = plan.linkCount || 0;
          const uploadedFilesCount = collectedReferenceFiles.length;
          const providedUrlsCount = parsedReferenceUrls.length;
          
          // Check file limit
          if (uploadedFilesCount > fileLimit) {
            return res.status(403).json({ 
              error: fileLimit === 0 
                ? `File upload not available on ${plan.name} plan. Upgrade to unlock this feature.`
                : `You can upload up to ${fileLimit} files on ${plan.name} plan. You attempted to upload ${uploadedFilesCount} files.`,
              limit: fileLimit,
              planName: plan.name,
              upgradeRequired: true,
              resourceType: 'files'
            });
          }
          
          // Check URL limit
          if (providedUrlsCount > linkLimit) {
            return res.status(403).json({ 
              error: linkLimit === 0 
                ? `URL/Link reference not available on ${plan.name} plan. Upgrade to unlock this feature.`
                : `You can add up to ${linkLimit} reference URLs on ${plan.name} plan. You attempted to add ${providedUrlsCount} URLs.`,
              limit: linkLimit,
              planName: plan.name,
              upgradeRequired: true,
              resourceType: 'urls'
            });
          }
        }
      }
    }

    // Validate relevance of files and links to title and keywords
    const validationResult = await validateReferenceMaterialRelevance({
      title,
      primaryKeywords,
      referenceUrls: parsedReferenceUrls,
      referenceFiles: collectedReferenceFiles
    });

    // If validation fails and user hasn't confirmed yet, ask for confirmation
    if (!validationResult.isRelevant && !userConfirmed) {
      return res.status(200).json({
        needsConfirmation: true,
        message:
          validationResult.message ||
          'The reference materials may not be relevant to your blog topic. Would you like to proceed anyway?',
        validationDetails: {
          reasoning: validationResult.details?.reasoning,
          irrelevantItems: validationResult.details?.irrelevantItems || [],
          confidence: validationResult.details?.confidence
        },
        data: {
          title,
          language,
          primaryKeywords,
          referenceUrls: parsedReferenceUrls,
          referenceFiles: collectedReferenceFiles
        }
      });
    }

    // If user hasn't confirmed yet, ask for confirmation
    // if (!userConfirmed) {
    // 	return res.status(200).json({
    // 		needsConfirmation: true,
    // 		message: 'Would you like to proceed further?',
    // 		data: {
    // 			title,
    // 			language,
    // 			primaryKeywords,
    // 			referenceUrls: parsedReferenceUrls,
    // 			referenceFiles: collectedReferenceFiles,
    // 		},
    // 	});
    // }

    // User confirmed, proceed with outline generation
    
    // Store feedback if provided
    const userComment = req.body?.comment;
    if (userComment && userId) {
      try {
        await db.feedback.create({
          userId: userId,
          comment: userComment.trim(),
          feedback: 'feedback for outline'
        });
      } catch (error) {
        console.error('Error saving feedback:', error);
        // Continue execution even if saving feedback fails
      }
    }

    let fff = await generateOutline(
      {
        title,
        language,
        primaryKeywords,
        referenceUrls: parsedReferenceUrls,
        referenceFiles: collectedReferenceFiles
      },
      feedback
    );
    //     let blogLanguage = language;

    //     const secondaryKeywords = req?.body?.secondaryKeywords ? req?.body?.secondaryKeywords.join('\n') : '';

    //     let feedbackPrompt;

    //     // Get reference data from Gemini based on title
    //     let referenceData = '';
    //     try {
    //       const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    //       const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    //       const referencePrompt = `Provide comprehensive reference data and information about "${title}".
    //       Include relevant facts, statistics, expert opinions, and key points that would be useful for creating a blog outline.
    //       Focus on authoritative sources and current information. Keep the response informative and factual.`;

    //       const referenceCompletion = await model.generateContent({
    //         contents: [
    //           {
    //             role: 'user',
    //             parts: [{ text: referencePrompt }]
    //           }
    //         ]
    //       });

    //       referenceData = referenceCompletion.response.text();
    //     } catch (error) {
    //       console.log('Error fetching reference data from Gemini:', error);
    //       await sendErrorToDiscord(
    //         { error, methodName: 'generateBlogStructure - Gemini Reference' },
    //         { developerError: 'Error fetching reference data from Gemini' }
    //       );
    //       // Continue without reference data if Gemini fails
    //       referenceData = '';
    //     }

    //     if (temp) {
    //       feedbackPrompt = `You have generated this output \n ${categories} in this output make changes as per provided feedback
    //                           \n
    //                           FeedBack: ${feedback}
    //                           `;
    //     }

    //     let result;

    //     let systemPrompt = ` Your role is to generate structured blog outline similar to **Example Output** provided. It not mandatory that the output should follow the same pattern as the example output, but it should follow the same structure and format.

    // **Your role is to regenerate a structured blog outline by considering the previous outline and incorporating user feedback.**

    // - **Context Awareness:**
    //   - **Previous Outline:** You have access to the previously generated outline structure.
    //   - **Feedback Integration:** Analyze user feedback to understand what needs to be changed, improved, or reorganized.
    //   - **Iterative Improvement:** Build upon the previous outline rather than starting from scratch, unless feedback requires major restructuring.

    // - **Feedback Integration Strategy:**
    //   - **Analyze Changes:** Identify specific changes requested in the feedback (add sections, remove sections, reorganize, refocus, etc.).
    //   - **Preserve Good Elements:** Keep well-structured parts of the previous outline that aren't contradicted by feedback.
    //   - **Enhance Weak Areas:** Improve sections that the feedback identifies as insufficient or unclear.
    //   - **Maintain Flow:** Ensure the modified outline maintains logical progression and coherence.

    // - **Adhering to Guidelines:**
    //   - **Keywords Integration:** Incorporate the provided **primary** and **secondary keywords** within the outline.
    //   - **Outline Formation:**
    //     - Consider the previous outline structure as a foundation.
    //     - Generate upto 10 H2 headings from the Referenced Data, modified according to feedback.
    //     - For each H2, generate relevant **H3 subheadings** incorporating feedback suggestions.
    //     - Ensure comprehensive coverage without missing key points from reference data.
    //   - **Flow Maintenance:** Ensure the outline maintains a logical and coherent flow for the blog content.

    // - **Data Utilization:**
    //   - **Reference Data:** Use the provided **reference data** as the primary knowledge source and also do web search if needed you can also use your knowledge.
    //   - **Previous Outline:** Use the previous outline as context for understanding the current structure.
    //   - **Feedback Application:** Apply user feedback to restructure, reorganize, or refocus the content outline.
    //   - **Relevance Check:** If the reference data is not relevant or sufficient, respond with error format.

    // **Reference Data for "${title}":**
    // ${referenceData}

    // - **Formatting and Style:**
    //   - **Output Format:** Provide the blog outline in proper **JSON format** without backticks.
    //   - **Response:** Start with a **square bracket [** and do not append additional information outside JSON.

    // - **Strict Compliance:**
    //   - Apply user feedback while maintaining reference data accuracy.
    //   - Consider previous outline structure for consistency.
    //   - Do not ignore feedback requirements.
    //   - Do not include extra content beyond JSON structure.
    //   - **No promotional content:** Do not include any promotional content while generating the outline. i.e. only Include the H2 and H3 headings relevant to the blog topic and keywords don't include any company name, product name, or any promotional content.`;

    //     let userPrompt = `
    // **Task:** Provide a blog outline based on the following details.

    // **Details:**

    // - **Title:** "${title}"
    // - **Primary Keyword:** ${primaryKeywords}
    // - **Secondary Keywords:** ${secondaryKeywords}
    // - **Language:** ${blogLanguage}

    // **Instructions:**

    // 1. **Outline Requirements:**
    //    - **H2 Headings:**  Generate up to 10 H2 headings based on the content and length of the Referenced Data, ensuring logical flow and coherence.
    //    - **H3 Subheadings:**  For each H2, create contextually relevant subheadings as needed.
    //    - **Keyword Inclusion:** Ensure that the provided primary and secondary keywords are included within the headings and subheadings.
    //    - **No promotional content:** Do not include any promotional content while generating the outline. i.e. only Include the H2 and H3 headings relevant to the blog topic and keywords don't include any company name, product name, or any promotional content.

    // 2. **Formatting:**
    //    - Present the structure in **JSON format** as shown in the example below.
    //    - **Do not** use backticks or any other formatting characters.
    //    - **Do not** add any additional explanations or text outside the JSON structure.

    // 3. **Validation:**
    //    - Only generate the blog structure if the reference data is relevant and sufficient to generate a blog in future based on the outline
    //    - If the reference data not relevant, respond with:

    //       [
    //         {{
    //           "error": "Your provided context is not enough or irrelevant to generate outline"
    //         }}
    //       ]

    // **Example Output:**
    // [
    //   {{
    //     "id": "1",
    //     "name": "The Importance of Product Descriptions in E-Commerce",
    //     "items": [
    //       {{
    //         "id": "11",
    //         "name": "Driving Conversions Through Effective Copy"
    //       }},
    //       {{
    //         "id": "12",
    //         "name": "Challenges in Scaling Content for Large Catalogs"
    //       }}
    //     ]
    //   }},
    //   {{
    //     "id": "2",
    //     "name": "Introducing Generative AI for Product Copywriting",
    //     "items": [
    //       {{
    //         "id": "21",
    //         "name": "What is Generative AI and How It Works"
    //       }},
    //       {{
    //         "id": "22",
    //         "name": "Top Tools for AI-Generated Content"
    //       }},
    //       {{
    //         "id": "23",
    //         "name": "Benefits for E-Commerce Teams"
    //       }},
    //       {{
    //         "id": "24",
    //         "name": "Limitations to Be Aware Of"
    //       }}
    //     ]
    //   }},
    //   {{
    //     "id": "3",
    //     "name": "Optimizing AI-Generated Content for E-Commerce SEO",
    //     "items": [
    //       {{
    //         "id": "31",
    //         "name": "Integrating Primary and Long-Tail Keywords"
    //       }},
    //       {{
    //         "id": "32",
    //         "name": "Structuring Product Descriptions for Crawlers"
    //       }},
    //       {{
    //         "id": "33",
    //         "name": "Avoiding Duplicate Content and Penalties"
    //       }}
    //     ]
    //   }},
    //   {{
    //     "id": "4",
    //     "name": "Manual vs AI-Generated Descriptions: A Practical Comparison",
    //     "items": [
    //       {{
    //         "id": "41",
    //         "name": "Speed and Cost Analysis"
    //       }},
    //       {{
    //         "id": "42",
    //         "name": "Quality, Accuracy, and Brand Tone"
    //       }}
    //     ]
    //   }},
    //   {{
    //     "id": "5",
    //     "name": "Best Practices for Using Generative AI in E-Commerce",
    //     "items": [
    //       {{
    //         "id": "51",
    //         "name": "Editing and Reviewing AI Output"
    //       }},
    //       {{
    //         "id": "52",
    //         "name": "Creating Templates for Consistency"
    //       }},
    //       {{
    //         "id": "53",
    //         "name": "Combining Human Creativity with Machine Speed"
    //       }},
    //       {{
    //         "id": "54",
    //         "name": "Testing and Measuring Performance"
    //       }}
    //     ]
    //   }},
    //   {{
    //     "id": "6",
    //     "name": "Conclusion and Future Trends",
    //     "items": [
    //       {{
    //         "id": "61",
    //         "name": "How AI Will Shape Product Content in the Next 5 Years"
    //       }}
    //     ]
    //   }}
    // ]

    // **Reference Data:** ${referenceData}

    // ### **Notes:**
    // - **Relevance:** Ensure that the generated structure is relevant to the provided title and reference data.
    // - **No Extra Content:** Do not include any additional content, explanations, or formatting beyond the JSON structure.
    // - **No promotional content:** Do not include any promotional content while generating the outline. i.e. only Include the H2 and H3 headings relevant to the blog topic and keywords don't include any company name, product name, or any promotional content.

    //     `;

    //     let genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    //     let modelPro = genAI.getGenerativeModel({ model: 'gemini-1.5-pro' });

    //     const completion_gem_pro = await modelPro.generateContent({
    //       contents: [
    //         {
    //           role: 'user',
    //           parts: [
    //             {
    //               text: systemPrompt
    //             },
    //             {
    //               text: userPrompt
    //             }
    //           ]
    //         }
    //       ]
    //     });
    //     result = completion_gem_pro.response.text();

    //     result = await result.replace(/```json|```/g, '');
    //     console.log(result);

    // If caller passed parsed outline (fff), stringify for DB TEXT storage
    const outlineForDb = typeof fff === 'string' ? fff : JSON.stringify(fff);

    // Handle outline regeneration tracking
    if (req.body.draftId) {
        const isRegeneration = temp || feedback; // temp or feedback indicates regeneration
        
        if (isRegeneration) {
            // Check and increment regeneration count for this draft
            const draft = await db.draft.findByPk(req.body.draftId);
            
            if (draft) {
                const currentCount = draft.outlineRegeneratedCount || 0;
                const maxRegenerations = 1; // 1 regeneration per blog for all users
                
                if (currentCount >= maxRegenerations) {
                    return res.status(403).json({ 
                        error: `You have reached the maximum outline regenerations (${maxRegenerations}) for this blog.`,
                        limit: maxRegenerations,
                        used: currentCount
                    });
                }
                
                // Increment the counter and update outline
                await db.draft.update(
                    {
                        outline: outlineForDb,
                        outlineRegeneratedCount: currentCount + 1
                    },
                    { where: { id: req.body.draftId } }
                );
            } else {
                // Draft not found, just save outline
                await db.draft.update(
                    { outline: outlineForDb },
                    { where: { id: req.body.draftId } }
                );
            }
        } else {
            // First time generation - just save outline, don't increment counter
            await db.draft.update(
                { outline: outlineForDb },
                { where: { id: req.body.draftId } }
            );
        }
    }

    return res.status(200).json({ text: outlineForDb });
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      { error, methodName: 'generateBlogStructure' },
      {
        developerError: 'error generating blog structure.'
      }
    );
    return res.status(400).json({ error: `Error generating blog structure: ${error.message}` });
  }
}

//NOTE - This code is for generating blog post
export async function generateBlogPost(req, res) {
  let user;
  let transaction;
  try {
    // 1. Start a transaction
    transaction = await db.sequelize.transaction();

    // 2. Check and Deduct Credits with Locking
    if (req.body.userId) {
      const blogUsage = await db.user_usages.findOne({
        where: { userId: req.body.userId },
        lock: db.Sequelize.Transaction.LOCK.UPDATE, // Lock this row
        transaction,
      });

      if (!blogUsage) {
        await transaction.rollback();
        return res.status(404).json({ error: 'User usage record not found.' });
      }

      const { blogCreated, blogLimit } = blogUsage.dataValues;

      if (blogCreated >= blogLimit) {
        await transaction.rollback();
        return res.status(403).json({ error: 'You have reached your blog creation limit.' });
      }

      await blogUsage.update(
        { blogCreated: blogCreated + 1 },
        { transaction }
      );
      
      // Commit the deduction immediately so other concurrent requests see the updated count
      await transaction.commit();
    } else {
        // Should catch this earlier, but keeping structure
        if (transaction) await transaction.rollback();
        return res.status(400).json({ error: `User is not logged in` });
    }
  } catch (error) {
    if (transaction && !transaction.finished) await transaction.rollback();
    console.error("Error in credit deduction:", error);
    return res.status(500).json({ error: 'Internal server error during credit check.' });
  }

  // Proceed with Generation (Credit has been deducted)
  try {
    let x;
    if (req.body.x) {
      let { blogContent } = await createBlog(req, res);
      x = blogContent;
    }
    let brandVoice = req.body.writingStyle?.brandVoice
      ? await db.brand_voice.findAll({
          where: { id: req.body.writingStyle.brandVoice }
        })
      : '';
    let aiPersona = req.body.writingStyle?.aiPersona
      ? await db.ai_persona.findAll({
          where: { id: req.body.writingStyle.aiPersona }
        })
      : '';

    let blogContent = req.body.blogContent ? await req.body.blogContent.replace(/```markdown|```/g, '') : x;

    // Use new language counter
    const language = req.body.language || 'en';
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 BLOG GENERATION - WORD COUNTING');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔹 Model received:', req.body.model || 'NOT PROVIDED');
    console.log('🔹 Language received:', language);
    console.log('🔹 Content length:', blogContent.length, 'characters');
    
    const countStartTime = Date.now();
    const { countContent } = await import('./helpers/languageCounter.js');
    const counts = countContent(blogContent, language);
    const countEndTime = Date.now();
    
    console.log('🔹 Count Results:');
    console.log('   - Words:', counts.words);
    console.log('   - Characters:', counts.characters);
    console.log('   - Primary Metric:', counts.primaryMetric);
    console.log('   - Display Value:', counts.displayValue);
    console.log('   - Display Label:', counts.displayLabel);
    console.log(`⏱️  Word counting time: ${countEndTime - countStartTime}ms (FAST! 🚀)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    //NOTE -  function to store blog into the database
    let blogId;
    if (req.body.userId) {
      user = await db.user.findOne({
        where: { id: req.body.userId }
      });
      const secondaryKeywordsFromReq = req?.body?.secondaryKeywords || req?.body?.secondary_keywords;
      let result = await db.blog.create({
        userId: req.body.userId,
        title: req.body.title,
        referenceLink: req.body.referenceLinkCount,
        secondaryKeywords: Array.isArray(secondaryKeywordsFromReq) ? secondaryKeywordsFromReq.join(', ') : secondaryKeywordsFromReq || '',
        internalLinks: req.body.internalLinksCount,
        brandVoice: brandVoice[0]?.dataValues.id,
        aiPersona: aiPersona[0]?.dataValues.id,
        words: [counts.words],
        characters: [counts.characters],
        primaryMetric: counts.primaryMetric,
        displayValue: [counts.displayValue],
        language: [req.body.language],
        plagarisedCount: 0,
        content: [blogContent]
      });
      blogId = result.id;
      console.log('✅ Blog saved with ID:', blogId, '| Words:', counts.words, '| Language:', language);
    } 
    
    // Usage Update and Logs (Usage already incremented, so just logging here or handling side effects)
    // Re-fetching to get current state if needed, or just using the fact we succeeded.
    // The original code incremented here. We already did.
    
    let blogUsage = await db.user_usages.findOne({ where: { userId: req.body.userId } }); // Fetch latest for logs

    db.logs.create({
      userId: req.body.userId,
      message: '1 Blog count is used',
      event: ['BLOG_CREATED'],
      count: -1,
      totalCount: blogUsage.dataValues.blogLimit - blogUsage.dataValues.blogCreated
    });
    
    // await addCustomerToList(process.env.ZOHO_LIST_FIRSTBLOG, user.email);
    if (blogUsage.dataValues.blogCreated == 1) { // This might be tricky if concurrent requests bump it to 2 quickly. 
      await assignTagToContact('Blog Created', user.email);
      let titles = await titleSuggestion(req.body.title);
      titles = JSON.parse(titles);
      // await listSubscribe({
      //   contactInfo: {
      //     'Contact Email': user.email,
      //     '1st suggestion title': titles[0],
      //     '2nd suggestion title': titles[1],
      //     '3rd suggestion title': titles[2]
      //   }
      // });
    }
    // await listSubscribe({
    //   contactInfo: {
    //     'Contact Email': user.email,
    //     'First Name': user.username,
    //     'Blog count': blogUsage.dataValues.blogCreated
    //   }
    // });

    // Handle Draft Deletion if needed
    if (req.body.draftId) {
        const blogDraft = await db.draft.findByPk(req.body.draftId);
        if (blogDraft) {
             await blogDraft.update({ deletedAt: new Date() });
        }
    }

    // Return Success
    let resultResponse = {
        blogContent: [blogContent],
        blogId: blogId
    }
    return res.status(200).json({ text: resultResponse.blogContent, blogId: resultResponse.blogId });

  } catch (error) {
    // REFUND LOGIC
     try {
        if (req.body.userId) {
            await db.user_usages.increment(
                { blogCreated: -1 },
                { where: { userId: req.body.userId } }
            );
        }
    } catch (refundError) {
        console.error("Failed to refund credit:", refundError);
    }

    await sendErrorToDiscord(
      { error, methodName: 'generateBlogPost' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error generating blog'
      }
    );
    return res.status(400).json({ error: `Error generating blog: ${error.message}` });
  }
}


// Function to count words in a given text
function countWords(text) {
  return text.split(/\s+/).length;
}

async function createBlog(req, res) {
  const {
    title = '',
    allStructures = '',
    uniqueIdentifier = '',
    language,
    primaryKeywords = '',
    userId = '',
    referenceLinkCount,
    internalLinksCount,
    writingStyle
  } = req.body || {};
  let blogLanguage = language;

  // const imageUrl = req.body.imageUrl ? req.body.imageUrl : '';
  const secondaryKeywordsFromReq = req?.body?.secondaryKeywords || req?.body?.secondary_keywords;
  const secondaryKeywords = Array.isArray(secondaryKeywordsFromReq) 
    ? secondaryKeywordsFromReq.join('\n') 
    : secondaryKeywordsFromReq || '';

  const linksArray = [];
  let model;
  try {
    const perfStart = Date.now();
    console.log('⏱️  PERFORMANCE TRACKING START:', new Date().toISOString());
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    let global = '';
    let namespace = uniqueIdentifier;

    req?.body?.links?.map((link) => {
      let temp = `link = '${link?.link}'; anchorWord = '${link?.keyword}'`;

      linksArray.push(temp);
    });

    //pinecone
    const vectorStore = await PineconeStore.fromExistingIndex(new OpenAIEmbeddings({ apiKey: process.env.OPENAIKEY }), {
      pineconeIndex,
      namespace
    });

    const results = await vectorStore.similaritySearch(`${title}   ${allStructures}`, 40);
    for (let value of results) {
      global = global.concat(value.pageContent);
    }

    const perfPinecone = Date.now();
    console.log(`⏱️  Pinecone search completed: ${perfPinecone - perfStart}ms`);
    
    model = writingStyle?.model;

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 MODEL PARAMETER FLOW CHECK');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📥 Request body writingStyle:', JSON.stringify(req.body.writingStyle, null, 2));
    console.log('🔹 writingStyle object:', writingStyle);
    console.log('🔹 writingStyle.model:', writingStyle?.model);
    console.log('🔹 Final model variable:', model);
    console.log('🔹 Language:', language);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    let brandVoice = writingStyle?.brandVoice
      ? await db.brand_voice.findAll({
          where: { id: writingStyle.brandVoice }
        })
      : '';
    let aiPersona = writingStyle?.aiPersona
      ? await db.ai_persona.findAll({
          where: { id: writingStyle.aiPersona }
        })
      : '';

    //NOTE - Blog generation prompt

    let systemPrompt = `
      You are a **blog writer** specialized in creating SEO-optimized blog posts based on the blog outline provided. Your tasks include:

- **Adhering to Brand Guidelines:**
  - **Brand Voice:** ${brandVoice[0]?.dataValues.brandVoice}
  - **AI Persona:** ${aiPersona[0]?.dataValues.aiPersona}

- **Formatting and Style:**
  - Write in **Markdown** language.
  - Maintain a **formal and informative** tone.
  - Utilize **bulleted lists** and **bold** important content where necessary.
  - Embed provided links using the exact format:
    markdown
    <a href="https://your-link.com" target="_blank">Your Keyword</a>
    ${linksArray.join('\n')}
  - Make sure to include all the anchorWord in blog post
  
- **Content Specifications:**
  - Base all information strictly on the provided **dataset**, which includes various studies and expert opinions on ${title}.
  - Ensure **keyword density** as specified.
  - Strictly follow the given **blog outline**, ensuring each **H2** contains at leas 3 **H3** titles and each **H3** contains at least **150 words**.
  - Do **not** use any external or generic knowledge outside the provided Reference data.
  - Do **not** create a separate reference section for links.
    `;

    let userPrompt = `
      **Task:** Write a comprehensive blog post on ${title} using the provided datasets, keywords, and links.

      **Reference Data** """${global}"""

**Requirements:**

1. **Word Count:**
   - Aim for a blog to be in the range of 1500 to 1800 word not more.

2. **Keywords:**
   - **Primary Keyword:** ${primaryKeywords} should appear with a **3% density**.
   - **Secondary Keywords:** ${secondaryKeywords} should each appear with a **1% density**.

3. **Language:** The blog should be written in **${blogLanguage}**.

4. **Links and Embedding:**
  - Embed the provided links within provided anchorWords using the specified format:
  markdown
  <a href="https://your-link.com" target="_blank">Your Keyword</a>

  ${linksArray.join('\n')}
   -  Make sure to include all the anchorWord in blog post    
   - Only embed links provided by the user.
   - **Do not** create a separate reference section for links.
   - If you will not embed provided link in blog post then you failed in your task.

5. **Blog Structure:**
   - Follow the structure specified in """${allStructures}""".
   - Strictly follow the given **blog outline**, ensuring each **H2** contains at leas 3 **H3** titles and each **H3** contains at least **150 words**.
   -  Make sure to include all the anchorWord in blog post
   - Integrate links in the specified sections using the provided anchorWords.

6. **Formatting:**
   - Maintain a **formal and informative** tone.
   - Use **bullets** and **bold text** where necessary to enhance readability.
   - Use statistics and facts if found in reference data to enhance users readability in a prominent position
   - Use quotes and comments from industry experts , if found in the reference data, to make sure the blog is factually correct. 
   - Adhere strictly to the link embedding format provided.

7. **Meta Information:**
   - **Meta Title:** Limit to **60 characters** and ensure it is relevant to the blog content.
   - **Meta Description:** Limit to **160 characters** and succinctly describe the blog content.
   - Include both at the end of the blog in the following format:
     markdown
     Meta Title: [Your Meta Title]
     Meta Description: [Your Meta Description]
     

**Output Format:**

- **Language:** Markdown.
- **Structure:** Follow the specified structure with integrated links.
- **Meta Information:** Include at the end, formatted as shown above.

**Fail Cases:**

- Using generic knowledge outside the provided dataset.
- Forgetting to include the links.
- Not including the specified keywords with the required density.
- Not meeting the word count range.
- Failing to embed links with anchorWords in the blog's structure.
- Not generating the required number of words per section.
- Embedding links with incorrect anchorWords.
- Missing any of the provided links.

    `;

    let blogContent;
    let genAI;
    // ------generating blog
    const perfBeforeAI = Date.now();
    console.log(`⏱️  Pre-AI setup completed: ${perfBeforeAI - perfStart}ms`);
    console.log(`🤖 Calling AI model: ${model} | Language: ${language}`);
    
    switch (model) {
      //SECTION - Gemini Model 1.5 pro
      case 'Gemini-1.5 Pro':
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        let modelPro = genAI.getGenerativeModel({
          model: 'gemini-1.5-pro'
        });

        const completion_gem_pro = await modelPro.generateContent({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: systemPrompt
                },
                {
                  text: userPrompt
                }
              ]
            }
          ]
        });
        blogContent = completion_gem_pro.response.text();
        break;

      //SECTION - Gemini Model 1.5 flash
      case 'Gemini-1.5 Flash':
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        let modelFlash = genAI.getGenerativeModel({
          model: 'gemini-1.5-flash'
        });

        const completion_gem_flash = await modelFlash.generateContent({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: systemPrompt
                },
                {
                  text: userPrompt
                }
              ]
            }
          ]
        });
        blogContent = completion_gem_flash.response.text();
        break;

      // SECTION -  OpenAI model o1-mini
      case 'GPT-o1-mini':
        let completion_open_o1;

        completion_open_o1 = await openai.chat.completions.create({
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ],
          model: 'o1-mini'
        });

        blogContent = completion_open_o1.choices[0].message.content;
        break;

      //SECTION - ANTROPIC Model
      case 'Claude 3.5-Sonet':
        const anthropic = new Anthropic({
          apiKey: process.env.ANTHROPIC_API_KEY
        });
        let completion_anthropic_sonnet;

        completion_anthropic_sonnet = await anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 3000,
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ]
        });

        if (completion_anthropic_sonnet.content[0].type === 'text') {
            blogContent = completion_anthropic_sonnet.content[0].text;
          } else {
            console.error('Unexpected Anthropic response content type:', completion_anthropic_sonnet.content[0]);
            blogContent = ''; // Default or error handling
        }

      //SECTION - OpenAI model GPT-4o
      case 'GPT-4o':
        let completion_open_4o;

        completion_open_4o = await openai.chat.completions.create({
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ],

          model: 'gpt-4o',

          max_tokens: 3000

          // temperature: 0.7
        });

        blogContent = completion_open_4o.choices[0].message.content;
        break;

      //SECTION - DeepSeek Model
      // case 'DeepSeek':
      //   let completion_deepseek;
      //   const open = new OpenAI({
      //     baseURL: 'https://api.deepseek.com',
      //     apiKey: process.env.DEEPSEEK_API
      //   });
      //   completion_deepseek = await open.chat.completions.create({
      //     messages: [
      //       {
      //         role: 'user',
      //         content: prompt
      //       }
      //     ],

      //     model: 'deepseek-chat',

      //     max_tokens: 3000

      //     // temperature: 0.7
      //   });

      //   blogContent = completion_deepseek.choices[0].message.content;
      //   break;
    }
    blogContent = await blogContent.replace(/```markdown|```/g, '');
    return { blogContent, brandVoice, aiPersona };
  } catch (error) {
    console.log(error);
    await sendErrorToDiscord(
      { error, methodName: 'createBlog' },
      {
        developerError: `Error creating blog with model ${model}`
      }
    );
  }
}
//----- Function for getting images from unsplash
export async function getImages(req, res) {
  let userQuery = req.body.topic;
  let url = `https://api.unsplash.com/search/photos?page=1&query=${userQuery}&client_id=${process.env.UNSPLASH_CLIENT_ID}`;

  try {
    const response = await fetch(url);

    // Correctly await the JSON conversion
    const data = await response.json();

    // Initialize the array to store URLs
    const regularUrls = [];

    // Use a for...of loop to await operations inside the loop
    if (data?.results) {
      for (const item of data.results) {
        regularUrls.push(item.urls.regular);
      }
    }
    // return regularUrls;
    res.status(200).json({ text: regularUrls });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getImages' },
      {
        developerError: 'Error fetching images'
      }
    );
    res.status(400).json({ error: 'Error generating image.' });
  }
}

export async function autocreateBlog(req, res) {
  const {
    title = '',
    allStructures = '',
    uniqueIdentifier = '',
    language,
    primaryKeywords = '',
    userId = '',
    referenceLinkCount,
    internalLinksCount,
    writingStyle
  } = req.body || {};
  let blogLanguage = language;

  // const imageUrl = req.body.imageUrl ? req.body.imageUrl : '';
  const secondaryKeywordsFromReq = req?.body?.secondaryKeywords || req?.body?.secondary_keywords;
  const secondaryKeywords = Array.isArray(secondaryKeywordsFromReq) 
    ? secondaryKeywordsFromReq.join('\n') 
    : secondaryKeywordsFromReq || '';

  const linksArray = [];
  let model;
  let transaction;
  try {
    // 1. Start a transaction
    transaction = await db.sequelize.transaction();

    // 2. Check and Deduct Credits with Locking
    if (req.body.userId) {
      const blogUsage = await db.user_usages.findOne({
        where: { userId: req.body.userId },
        lock: db.Sequelize.Transaction.LOCK.UPDATE,
        transaction,
      });

      if (!blogUsage) {
        await transaction.rollback();
        return res.status(404).json({ error: 'User usage record not found.' });
      }

      const { blogCreated, blogLimit } = blogUsage.dataValues;

      if (blogCreated >= blogLimit) {
        await transaction.rollback();
        return res.status(403).json({ error: 'You have reached your blog creation limit.' });
      }

      await blogUsage.update(
        { blogCreated: blogCreated + 1 },
        { transaction }
      );
      
      await transaction.commit();
    } else {
        if (transaction) await transaction.rollback();
        return res.status(400).json({ error: `User is not logged in` });
    }

    req?.body?.links?.map((link) => {
      let temp = `link = '${link?.link}'; anchorWord = '${link?.keyword}'`;

      linksArray.push(temp);
    });

    model = 'Gemini-2.5 Pro';

    let brandVoice = writingStyle?.brandVoice
      ? await db.brand_voice.findAll({
          where: { id: writingStyle.brandVoice }
        })
      : '';
    let aiPersona = writingStyle?.aiPersona
      ? await db.ai_persona.findAll({
          where: { id: writingStyle.aiPersona }
        })
      : '';

    let brandVoiceStr = brandVoice[0]?.dataValues.brandVoice || 'Professional';
    let aiPersonaStr = aiPersona[0]?.dataValues.aiPersona || 'Writer';

    //NOTE - Blog generation prompt

    let systemPrompt = `
    You are a **blog writer** specialized in creating SEO-optimized blog posts based on the blog outline provided. Your tasks include:

- **Adhering to Brand Guidelines:**
- **Brand Voice:** ${brandVoiceStr}
- **AI Persona:** ${aiPersonaStr}

- **Formatting and Style:**
- Write in **Markdown** language.
- Maintain a **formal and informative** tone.
- Utilize **bulleted lists** and **bold** important content where necessary.
- Embed provided links using the exact format:
  markdown
  <a href="https://your-link.com" target="_blank">Your Keyword</a>
  ${linksArray.join('\n')}
- Make sure to include all the anchorWord in blog post

- **Content Specifications:**
- Base all information strictly on the provided **dataset**, which includes various studies and expert opinions on ${title}.
- Ensure **keyword density** as specified.
- Strictly follow the given **blog Structure**, ensuring each **H2** contains at leas 3 **H3** titles and each **H3** contains at least **150 words**.
- Do **not** use any external or generic knowledge outside the provided Reference data.
- Do **not** create a separate reference section for links.
  `;

    let userPrompt = `ROLE: You are an expert SEO Content Strategist and Writer. Your task is to generate a comprehensive, high-quality, and well-structured blog post that is optimized for search engines and provides excellent value to the reader.

BASE INSTRUCTIONS:
1.  **Adhere to Structure:** Follow the Approved Structure's H2 and H3 structure exactly.
2.  **Source Context:** Base the content on the knowledge you have, prioritizing any reference data context provided during Structure generation.
3.  **Keywords:** Naturally integrate the Primary Keyword ("${primaryKeywords}") and Secondary Keywords ("${secondaryKeywords}"). The primary keyword should appear in the first paragraph.
4.  **Tone/Style:** Maintain a professional, educational, and non-promotional tone, consistent with the selected Brand Voice: "${brandVoiceStr}".

QUALITY & SEO GUIDELINES (CRITICAL):
1.  **Content Depth & Rich Formatting:**
*   Provide in-depth, comprehensive information for each section. Do not write superficial content.
*   **Crucially, use rich formatting to enhance readability. Use Markdown tables for comparisons or data, and use bullet points for lists wherever appropriate.** This is mandatory.
2.  **E-E-A-T (Experience, Expertise, Authoritativeness, Trust):**
*   Write with authority and expertise.
*   Demonstrate experience with practical examples or phrasing like "In practice..." or "A common challenge is...".
*   Ensure all information is accurate and trustworthy.
3.  **Linking Strategy:**
*   **Internal Links:** Seamlessly integrate the following internal links where the text naturally discusses the associated keyword. Format them as Markdown links: \`[keyword text](URL)\`. Do not just list them.
    ${
      linksArray.length > 0
        ? linksArray.map((l) => `- Keyword: "${l.keyword}", URL: ${l.url}`).join('\n')
        : '  (No internal links provided.)'
    }
*   **External Links:** To boost authority, include 2-3 relevant, high-quality external links to non-competitive, authoritative sources (like Wikipedia, research papers, or industry leaders).

DETAILS:
- Title: "${title}"
- Language: ${blogLanguage}

APPROVED OUTLINE (Do NOT change this structure):
${JSON.stringify(allStructures, null, 2)}

OUTPUT: Generate the full blog content in Markdown format, starting with the Title (# ${title}).`;

    let blogContent;
    let genAI;
    // ------generating blog
    let normalizedModel = model.toLowerCase();
    if (normalizedModel.includes('2.5') && normalizedModel.includes('flash')) normalizedModel = 'gemini-2.5-flash';
    else if (normalizedModel.includes('2.5') && normalizedModel.includes('pro')) normalizedModel = 'gemini-2.5-pro'; 
    else if (normalizedModel.includes('1.5') && normalizedModel.includes('flash')) normalizedModel = 'gemini-2.5-flash';
    else if (normalizedModel.includes('1.5') && normalizedModel.includes('pro')) normalizedModel = 'gemini-2.5-pro';
    else if (normalizedModel.includes('gpt-4o')) normalizedModel = 'gpt-4o';
    else if (normalizedModel.includes('claude')) normalizedModel = 'claude-3-5-sonnet-20241022';
    else if (normalizedModel.includes('o1-mini')) normalizedModel = 'o1-mini';
    else if (normalizedModel.includes('o1-preview')) normalizedModel = 'o1-preview';

    switch (normalizedModel) {
      //SECTION - Gemini Model 2.5 pro
      case 'gemini-1.5-pro': // Fallback if still passed as such
      case 'gemini-2.5-pro':
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        let modelPro = genAI.getGenerativeModel({
          model: 'gemini-2.5-pro'
        });

        const completion_gem_pro = await modelPro.generateContent({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: systemPrompt
                },
                {
                  text: userPrompt
                }
              ]
            }
          ]
        });
        blogContent = completion_gem_pro.response.text();
        break;

      //SECTION - Gemini Model 2.5 flash
      case 'gemini-2.5-flash':
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        let modelFlash = genAI.getGenerativeModel({
          model: 'gemini-2.5-flash'
        });

        const completion_gem_flash = await modelFlash.generateContent({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: systemPrompt
                },
                {
                  text: userPrompt
                }
              ]
            }
          ]
        });
        blogContent = completion_gem_flash.response.text();
        break;
      
      // Legacy fallback for 1.5 flash if needed
      case 'gemini-1.5-flash':
         genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
         let modelFlash15 = genAI.getGenerativeModel({
            model: 'gemini-1.5-flash'
         });
         const completion_gem_flash15 = await modelFlash15.generateContent({
            contents: [ { role: 'user', parts: [ { text: systemPrompt }, { text: userPrompt } ] } ]
         });
         blogContent = completion_gem_flash15.response.text();
         break;

      //SECTION - Claude 3.5 Sonnet
      case 'claude-3-5-sonnet-20241022':
        const anthropic = new Anthropic({
          apiKey: process.env.ANTHROPIC_API_KEY
        });
        let completion_anthropic_sonnet;

        completion_anthropic_sonnet = await anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 3000,
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ]
        });

        if (completion_anthropic_sonnet.content[0].type === 'text') {
          blogContent = completion_anthropic_sonnet.content[0].text;
        } else {
          blogContent = '';
        }
        break;

      //SECTION - OpenAI model GPT-4o
      case 'gpt-4o':
        let completion_open_4o;

        completion_open_4o = await openai.chat.completions.create({
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ],

          model: 'gpt-4o',

          max_tokens: 3000

          // temperature: 0.7
        });

        blogContent = completion_open_4o.choices[0].message.content;
        break;
      
      case 'o1-mini':
         let completion_open_o1;
         completion_open_o1 = await openai.chat.completions.create({
          messages: [
            {
              role: 'assistant',
              content: systemPrompt
            },
            {
              role: 'user',
              content: userPrompt
            }
          ],
          model: 'o1-mini'
         });
         blogContent = completion_open_o1.choices[0].message.content;
         break;
         
       case 'o1-preview':
         let completion_open_o1_preview;
         completion_open_o1_preview = await openai.chat.completions.create({
          messages: [
            { role: 'assistant', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          model: 'o1-preview'
         });
         blogContent = completion_open_o1_preview.choices[0].message.content;
         break;
         
      default:
         console.log('Unrecognized model:', model, 'normalized:', normalizedModel);
         throw new Error(`Model ${model} not supported`);
    }
    blogContent = await blogContent.replace(/```markdown|```/g, '');
    
    // Use new language counter
    const language = req.body.language || 'en';
    console.log('🔍 AutoCreate Blog - Language:', language);
    const { countContent } = await import('./helpers/languageCounter.js');
    const counts = countContent(blogContent, language);
    console.log('📊 AutoCreate Count Results:', {
      words: counts.words,
      characters: counts.characters,
      primaryMetric: counts.primaryMetric,
      displayValue: counts.displayValue,
      displayLabel: counts.displayLabel
    });

    //NOTE -  function to store blog into the database
    let user;
    let blogId;
    if (req.body.userId) {
      user = await db.user.findOne({
        where: { id: req.body.userId }
      });
      let result = await db.blog.create({
        userId: req.body.userId,
        title: req.body.title,
        referenceLink: req.body.referenceLinkCount,
        secondaryKeywords: Array.isArray(secondaryKeywordsFromReq) ? secondaryKeywordsFromReq.join(', ') : secondaryKeywordsFromReq || '',
        internalLinks: req.body.internalLinksCount,
        brandVoice: brandVoice[0]?.dataValues.id,
        aiPersona: aiPersona[0]?.dataValues.id,
        words: [counts.words],
        characters: [counts.characters],
        primaryMetric: counts.primaryMetric,
        displayValue: [counts.displayValue],
        language: [req.body.language],
        plagarisedCount: 0,
        content: [blogContent]
      });
      blogId = result.id;
    } else {
      return res.status(400).json({ error: `User is not logged in` });
    }
    let result = {
      blogContent: [blogContent],
      blogId: blogId
    };

    let blogUsage = await db.user_usages.findOne({
      where: { userId: req.body.userId }
    });

    db.logs.create({
      userId: req.body.userId,
      message: '1 Blog count is used',
      event: ['BLOG_CREATED'],
      count: -1,
      totalCount: blogUsage.dataValues.blogLimit - blogUsage.dataValues.blogCreated
    });

    if(blogUsage.dataValues.blogLimit == blogUsage.dataValues.blogCreated){
      await assignTagToContact('Credits Exhausted', user.email);
    }

    // await addCustomerToList(process.env.ZOHO_LIST_FIRSTBLOG, user.email);
    if (blogUsage.dataValues.blogCreated == 1) {
      await assignTagToContact('Blog Created', user.email);
      let titles = await titleSuggestion(req.body.title);
      titles = JSON.parse(titles);
      // await listSubscribe({
      //   contactInfo: {
      //     'Contact Email': user.email,
      //     '1st suggestion title': titles[0],
      //     '2nd suggestion title': titles[1],
      //     '3rd suggestion title': titles[2]
      //   }
      // });
    }
    // await listSubscribe({
    //   contactInfo: {
    //     'Contact Email': user.email,
    //     'First Name': user.username,
    //     'Blog count': blogUsage.dataValues.blogCreated
    //   }
    // });

    const draftIdToFind = req.body.draftId || req.body.id || req.body.user_id;
    if (!draftIdToFind || draftIdToFind === '') {
       return res.status(400).json({ error: 'Draft ID is missing' });
    }
    const blog = await db.draft.findByPk(draftIdToFind);
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    await blog.update({ deletedAt: new Date() });

    return res.status(200).json({ text: result.blogContent, blogId: result.blogId });
  } catch (error) {
    if (transaction && !transaction.finished) await transaction.rollback();
    // REFUND LOGIC
     try {
        if (req.body.userId) {
            await db.user_usages.increment(
                { blogCreated: -1 },
                { where: { userId: req.body.userId } }
            );
        }
    } catch (refundError) {
        console.error("Failed to refund credit:", refundError);
    }
    console.log(error);
    await sendErrorToDiscord(
      { error, methodName: 'createBlog' },
      {
        developerError: `Error creating blog with model ${model}`
      }
    );
  }
}

// Helper function to get AI stream based on model
async function* getAiStream(model, systemPrompt, userPrompt) {
  let normalizedModel = model.toLowerCase();
  if (normalizedModel.includes('2.5') && normalizedModel.includes('flash')) normalizedModel = 'gemini-2.5-flash';
  else if (normalizedModel.includes('2.5') && normalizedModel.includes('pro')) normalizedModel = 'gemini-2.5-pro';
  else if (normalizedModel.includes('1.5') && normalizedModel.includes('flash')) normalizedModel = 'gemini-1.5-flash';
  else if (normalizedModel.includes('1.5') && normalizedModel.includes('pro')) normalizedModel = 'gemini-1.5-pro';
  else if (normalizedModel.includes('gpt-4o')) normalizedModel = 'gpt-4o';
  else if (normalizedModel.includes('claude')) normalizedModel = 'claude-3-5-sonnet-20241022';
  else if (normalizedModel.includes('o1-mini')) normalizedModel = 'o1-mini';
  else if (normalizedModel.includes('o1-preview')) normalizedModel = 'o1-preview';

  if (normalizedModel.includes('gemini')) {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const modelInstance = genAI.getGenerativeModel({ model: normalizedModel });
    const result = await modelInstance.generateContentStream({
      contents: [
        {
          role: 'user',
          parts: [
            { text: systemPrompt },
            { text: userPrompt }
          ]
        }
      ]
    });
    for await (const chunk of result.stream) {
      yield chunk.text();
    }
  } else if (normalizedModel.includes('gpt') || normalizedModel.includes('o1')) {
    const stream = await openai.chat.completions.create({
      model: normalizedModel,
      messages: [
        { role: 'assistant', content: systemPrompt }, // Using assistant for system-like for o1 models if needed, else system
        { role: 'user', content: userPrompt }
      ],
      stream: true,
    });
    for await (const chunk of stream) {
      yield chunk.choices[0]?.delta?.content || '';
    }
  } else if (normalizedModel.includes('claude')) {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const stream = await anthropic.messages.stream({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 3000,
      messages: [
        { role: 'assistant', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    });
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta && event.delta.text) {
        yield event.delta.text;
      } else if (event.type === 'text_delta' && event.text) {
        yield event.text;
      }
    }
  }
}

export async function autocreateBlogStream(req, res) {
  const {
    title = '',
    allStructures = '',
    uniqueIdentifier = '',
    language,
    primaryKeywords = '',
    userId = '',
    referenceLinkCount,
    internalLinksCount,
    writingStyle
  } = req.body || {};
  let blogLanguage = language;
  const secondaryKeywordsFromReq = req?.body?.secondaryKeywords || req?.body?.secondary_keywords;
  const secondaryKeywords = Array.isArray(secondaryKeywordsFromReq) 
    ? secondaryKeywordsFromReq.join('\n') 
    : secondaryKeywordsFromReq || '';
  const linksArray = [];
  let model = writingStyle?.model || 'Gemini-2.5 Pro';
  let transaction;

  try {
    // 1. SSE Setup
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // 2. Credit Deduction
    transaction = await db.sequelize.transaction();
    if (req.body.userId) {
      const blogUsage = await db.user_usages.findOne({
        where: { userId: req.body.userId },
        lock: db.Sequelize.Transaction.LOCK.UPDATE,
        transaction,
      });

      if (!blogUsage) {
        await transaction.rollback();
        sendEvent({ error: 'User usage record not found.' });
        return res.end();
      }

      const { blogCreated, blogLimit } = blogUsage.dataValues;
      if (blogCreated >= blogLimit) {
        await transaction.rollback();
        sendEvent({ error: 'You have reached your blog creation limit.' });
        return res.end();
      }

      await blogUsage.update({ blogCreated: blogCreated + 1 }, { transaction });
      await transaction.commit();
    } else {
      if (transaction) await transaction.rollback();
      sendEvent({ error: 'User is not logged in' });
      return res.end();
    }

    // 3. Prepare Prompts (copied from autocreateBlog)
    req?.body?.links?.map((link) => {
      let temp = `link = '${link?.link}'; anchorWord = '${link?.keyword}'`;
      linksArray.push(temp);
    });

    let brandVoice = writingStyle?.brandVoice
      ? await db.brand_voice.findAll({ where: { id: writingStyle.brandVoice } })
      : '';
    let aiPersona = writingStyle?.aiPersona
      ? await db.ai_persona.findAll({ where: { id: writingStyle.aiPersona } })
      : '';

    const brandVoiceStr = brandVoice[0]?.dataValues.brandVoice || 'Professional';
    const aiPersonaStr = aiPersona[0]?.dataValues.aiPersona || 'Writer';

    let systemPrompt = `
    You are a **blog writer** specialized in creating SEO-optimized blog posts based on the blog outline provided. Your tasks include:

- **Adhering to Brand Guidelines:**
- **Brand Voice:** ${brandVoiceStr}
- **AI Persona:** ${aiPersonaStr}

- **Formatting and Style:**
- Write in **Markdown** language.
- Maintain a **formal and informative** tone.
- Utilize **bulleted lists** and **bold** important content where necessary.
- Embed provided links using the exact format:
  markdown
  <a href="https://your-link.com" target="_blank">Your Keyword</a>
  ${linksArray.join('\n')}
- Make sure to include all the anchorWord in blog post

- **Content Specifications:**
- Base all information strictly on the provided **dataset**, which includes various studies and expert opinions on ${title}.
- Ensure **keyword density** as specified.
- Strictly follow the given **blog Structure**, ensuring each **H2** contains at leas 3 **H3** titles and each **H3** contains at least **150 words**.
- Do **not** use any external or generic knowledge outside the provided Reference data.
- Do **not** create a separate reference section for links.
    `;

    let userPrompt = `ROLE: You are an expert SEO Content Strategist and Writer. Your task is to generate a comprehensive, high-quality, and well-structured blog post that is optimized for search engines and provides excellent value to the reader.

BASE INSTRUCTIONS:
1.  **Adhere to Structure:** Follow the Approved Structure's H2 and H3 structure exactly.
2.  **Source Context:** Base the content on the knowledge you have, prioritizing any reference data context provided during Structure generation.
3.  **Keywords:** Naturally integrate the Primary Keyword ("${primaryKeywords}") and Secondary Keywords ("${secondaryKeywords}"). The primary keyword should appear in the first paragraph.
4.  **Tone/Style:** Maintain a professional, educational, and non-promotional tone, consistent with the selected Brand Voice: "${brandVoiceStr}".

QUALITY & SEO GUIDELINES (CRITICAL):
1.  **Content Depth & Rich Formatting:**
*   Provide in-depth, comprehensive information for each section. Do not write superficial content.
*   **Crucially, use rich formatting to enhance readability. Use Markdown tables for comparisons or data, and use bullet points for lists wherever appropriate.** This is mandatory.
2.  **E-E-A-T (Experience, Expertise, Authoritativeness, Trust):**
*   Write with authority and expertise.
*   Demonstrate experience with practical examples or phrasing like "In practice..." or "A common challenge is...".
*   Ensure all information is accurate and trustworthy.
3.  **Linking Strategy:**
*   **Internal Links:** Seamlessly integrate the following internal links where the text naturally discusses the associated keyword. Format them as Markdown links: \`[keyword text](URL)\`. Do not just list them.
    ${
      linksArray.length > 0
        ? linksArray.map((l) => `- Keyword: "${l.keyword}", URL: ${l.url}`).join('\n')
        : '  (No internal links provided.)'
    }
*   **External Links:** To boost authority, include 2-3 relevant, high-quality external links to non-competitive, authoritative sources (like Wikipedia, research papers, or industry leaders).

DETAILS:
- Title: "${title}"
- Language: ${blogLanguage}

APPROVED OUTLINE (Do NOT change this structure):
${JSON.stringify(allStructures, null, 2)}

OUTPUT: Generate the full blog content in Markdown format, starting with the Title (# ${title}).`;

    // 4. Start Streaming
    let fullContent = '';
    const stream = getAiStream(model, systemPrompt, userPrompt);
    
    for await (const chunk of stream) {
      fullContent += chunk;
      sendEvent({ type: 'content', chunk });
    }

    fullContent = fullContent.replace(/```markdown|```/g, '');

    // 5. Post-Generation: Word Count and DB Save
    const { countContent } = await import('./helpers/languageCounter.js');
    const counts = countContent(fullContent, language || 'en');
    
    let blogId;
    if (req.body.userId) {
      let result = await db.blog.create({
        userId: req.body.userId,
        title: req.body.title,
        referenceLink: req.body.referenceLinkCount,
        internalLinks: req.body.internalLinksCount,
        secondaryKeywords: Array.isArray(secondaryKeywordsFromReq) ? secondaryKeywordsFromReq.join(', ') : secondaryKeywordsFromReq || '',
        brandVoice: brandVoice[0]?.dataValues.id,
        aiPersona: aiPersona[0]?.dataValues.id,
        words: [counts.words],
        characters: [counts.characters],
        primaryMetric: counts.primaryMetric,
        displayValue: [counts.displayValue],
        language: [req.body.language],
        plagarisedCount: 0,
        content: [fullContent]
      });
      blogId = result.id;
    }

    // 6. Finalize: Logs and Draft Deletion
    const draftIdToFind = req.body.draftId || req.body.id || req.body.user_id;
    if (draftIdToFind) {
      await db.draft.update({ deletedAt: new Date() }, { where: { id: draftIdToFind } });
    }

    let blogUsage = await db.user_usages.findOne({ where: { userId: req.body.userId } });
    db.logs.create({
      userId: req.body.userId,
      message: '1 Blog count is used',
      event: ['BLOG_CREATED'],
      count: -1,
      totalCount: blogUsage.dataValues.blogLimit - blogUsage.dataValues.blogCreated
    });

    sendEvent({ type: 'done', blogId });
    res.end();

  } catch (error) {
    if (transaction && !transaction.finished) await transaction.rollback();
    // Refund credit
    try {
      if (req.body.userId) {
        await db.user_usages.increment({ blogCreated: -1 }, { where: { userId: req.body.userId } });
      }
    } catch (refundError) {
      console.error("Failed to refund credit:", refundError);
    }
    console.error('Streaming error:', error);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
}

export const generateOutline = async (data, feedback) => {
  console.log('data>>>>>>>>>>>>>>>>>><<<<<<<<<<<>??????', data);

  let apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({ apiKey });

  // Normalize inbound data to avoid undefined errors when building prompts
  const normalizedData = {
    title: data?.title ?? '',
    language: data?.language ?? 'English',
    primaryKeyword: data?.primaryKeyword ?? data?.primaryKeywords ?? '',
    secondaryKeywords: Array.isArray(data?.secondaryKeywords)
      ? data.secondaryKeywords
      : typeof data?.secondaryKeywords === 'string'
      ? data.secondaryKeywords
          .split(/\s*(?:,|\n|\|)\s*/)
          .map((k) => k.trim())
          .filter(Boolean)
      : [],
    referenceFiles: Array.isArray(data?.referenceFiles) ? data.referenceFiles : [],
    referenceUrls: Array.isArray(data?.referenceUrls) ? data.referenceUrls : [],
    llmModel: (() => {
        let m = data?.llmModel;
        if (!m) return 'gemini-2.5-flash';
        m = m.toLowerCase();
        if (m.includes('2.5')) return 'gemini-2.5-flash';
        if (m.includes('1.5') && m.includes('pro')) return 'gemini-1.5-pro-002'; // or stable version
        if (m.includes('1.5') && m.includes('flash')) return 'gemini-1.5-flash-002'; // or stable version
        if (m.includes('gpt-4o')) return 'gpt-4o';
        return 'gemini-2.5-flash'; // Fallback
    })(),
    outline: Array.isArray(data?.outline) ? data.outline : []
  };



  // Agentic flow for initial generation
  // 1. Planner Agent: Generate H2s
  const plannerPrompt = PLANNING_PROMPT(normalizedData);
  const plannerContentParts = await buildContentParts(plannerPrompt, normalizedData);
  const plannerResponse = await ai.models.generateContent({
    model: normalizedData.llmModel,
    contents: { parts: plannerContentParts },
    config: {
      tools: [{ googleSearch: {} }]
    }
  });
  const h2Plan = cleanAndParseJson(plannerResponse.text);

  if (!h2Plan || h2Plan.length === 0) {
    throw new Error('Cannot proceed with current title. If you confident this title is relevant, please try.');
  }

  // 2. Executor Agent: Generate H3s for each H2 in parallel
  const outlinePromises = h2Plan.map(async (h2Name, i) => {
    const h2Id = (i + 1).toString();
    const executorPrompt = EXECUTION_PROMPT(normalizedData, h2Name, h2Id);
    const executorContentParts = await buildContentParts(executorPrompt, normalizedData);

    const executorResponse = await ai.models.generateContent({
      model: normalizedData.llmModel,
      contents: { parts: executorContentParts },
      config: {
        tools: [{ googleSearch: {} }]
      }
    });

    return cleanAndParseJson(executorResponse.text);
  });

  const fullOutline = await Promise.all(outlinePromises);
  return fullOutline;
};


const EXECUTION_PROMPT = (data, h2_name, h2_id) => `
ROLE: You are a Blog Section Detail Agent. Your task is to generate the H3 subheadings for a single H2 heading.
INSTRUCTIONS:
1. Use the provided H2 Name as the context for this section.
2. If the Reference Data is empty, use the Google Search Tool to fetch specific details for this H2.
3. Generate 3 to 5 relevant H3 subheadings for the H2.
4. Output ONLY a single JSON object that follows the specified format. DO NOT add any other text or comments.

DETAILS:
- Blog Title: "${data.title}"
- H2 Section to detail: "${h2_name}"
- Primary Keyword: "${data.primaryKeyword}"
- Secondary Keywords: "${(Array.isArray(data.secondaryKeywords) ? data.secondaryKeywords : []).join(', ')}"
- Reference Data Summary: ${(Array.isArray(data.referenceFiles) ? data.referenceFiles : []).length} files and ${
  (Array.isArray(data.referenceUrls) ? data.referenceUrls : []).length
} URLs provided.

EXAMPLE OUTPUT:
{
  "id": "${h2_id}",
  "name": "${h2_name}",
  "items": [
    {"id": "${h2_id}1", "name": "Deep Dive into Amazon Aurora"},
    {"id": "${h2_id}2", "name": "Comparing RDS Engines"},
    {"id": "${h2_id}3", "name": "Managed Services for RDS"}
  ]
}
`;

const PLANNING_PROMPT = (data) => `
ROLE: You are a Blog Outline Planner Agent. Your task is to determine the main structure (H2 headings) for a comprehensive blog post.
INSTRUCTIONS:
1. Use the provided Title and Keywords to create a logical, comprehensive structure.
2. If the Reference Data is empty, use the Google Search Tool to understand the topic.
3. Generate exactly 5 to 10 H2 headings.
4. The final H2 heading MUST be a concluding section, such as "Conclusion", "Final Thoughts", or "Summary".
5. Output ONLY a clean JSON array of strings, where each string is an H2 heading. DO NOT add any other text, pre-amble, or comments.
6. If you cannot find sufficient context from search or reference data, output an empty array [].


DETAILS:
- Title: "${data.title}"
- Primary Keyword: "${data.primaryKeyword}"
- Secondary Keywords: "${(Array.isArray(data.secondaryKeywords) ? data.secondaryKeywords : []).join(', ')}"
- Language: ${data.language}
- Reference Data Summary: ${(Array.isArray(data.referenceFiles) ? data.referenceFiles : []).length} files and ${
  (Array.isArray(data.referenceUrls) ? data.referenceUrls : []).length
} URLs provided.
`;

const buildContentParts = async (prompt, data) => {
  const parts = [{ text: prompt }];
  return parts;
};

const cleanAndParseJson = (text) => {
  // The model might return JSON wrapped in markdown ```json ... ```
  const cleanedText = text
    .replace(/^```json\s*/, '')
    .replace(/```\s*$/, '')
    .trim();
  try {
    return JSON.parse(cleanedText);
  } catch (e) {
    console.error('Failed to parse JSON from model response:', text);
    // Throw a more informative error
    throw new Error(`Model returned invalid JSON. Response text: "${text}"`);
  }
};

export const generateAutoBlogPost = async (data, outline, apiKey) => {
  if (!apiKey) throw new Error('API Key is required.');
  const ai = new GoogleGenAI({ apiKey });

  const prompt = FINAL_BLOG_PROMPT(data, outline);
  const contentParts = await buildContentParts(prompt, data);

  const responseStream = await ai.models.generateContentStream({
    model: data.llmModel,
    contents: { parts: contentParts },
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  let blogContent = '';
  for await (const chunk of responseStream) {
    blogContent += chunk.text;
  }
  return blogContent;
};

const FINAL_BLOG_PROMPT = (data, outline) => `
ROLE: You are an expert SEO Content Strategist and Writer. Your task is to generate a comprehensive, high-quality, and well-structured blog post that is optimized for search engines and provides excellent value to the reader.

BASE INSTRUCTIONS:
1.  **Adhere to Outline:** Follow the Approved Outline's H2 and H3 structure exactly.
2.  **Source Context:** Base the content on the knowledge you have, prioritizing any reference data context provided during outline generation.
3.  **Keywords:** Naturally integrate the Primary Keyword ("${
  data.primaryKeyword
}") and Secondary Keywords ("${data.secondaryKeywords.join(
  ', '
)}"). The primary keyword should appear in the first paragraph.
4.  **Tone/Style:** Maintain a professional, educational, and non-promotional tone, consistent with the selected Brand Voice: "${
  data.brandVoice
}".

QUALITY & SEO GUIDELINES (CRITICAL):
1.  **Content Depth & Rich Formatting:**
    *   Provide in-depth, comprehensive information for each section. Do not write superficial content.
    *   **Crucially, use rich formatting to enhance readability. Use Markdown tables for comparisons or data, and use bullet points for lists wherever appropriate.** This is mandatory.
2.  **E-E-A-T (Experience, Expertise, Authoritativeness, Trust):**
    *   Write with authority and expertise.
    *   Demonstrate experience with practical examples or phrasing like "In practice..." or "A common challenge is...".
    *   Ensure all information is accurate and trustworthy.
3.  **Linking Strategy:**
    *   **Internal Links:** Seamlessly integrate the following internal links where the text naturally discusses the associated keyword. Format them as Markdown links: \`[keyword text](URL)\`. Do not just list them.
        ${
          data.interlinks.length > 0
            ? data.interlinks.map((l) => `- Keyword: "${l.keyword}", URL: ${l.url}`).join('\n')
            : '  (No internal links provided.)'
        }
    *   **External Links:** To boost authority, include 2-3 relevant, high-quality external links to non-competitive, authoritative sources (like Wikipedia, research papers, or industry leaders).

DETAILS:
- Title: "${data.title}"
- Language: ${data.language}

APPROVED OUTLINE (Do NOT change this structure):
${JSON.stringify(outline, null, 2)}

OUTPUT: Generate the full blog content in Markdown format, starting with the Title (# ${data.title}).
`;
