import db from '../models/index.js';
import { chromium } from 'playwright';
import fs from 'fs';
import OpenAI from 'openai';

import { PDFLoader } from 'langchain/document_loaders/fs/pdf';
import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import { brandVoiceStep1Prompt, brandVoiceStep2Prompt } from '../helpers/prompt.js';
const openai = new OpenAI({ apiKey: process.env.OPENAIKEY });

export const storeBrandVoice = async (req, res) => {
  let brandVoice = req.body.content;
  let type = 'TEXT';
  // if (req.body.inputType == 'webUrl') {
  //   try {
  //     let baseurl = req.body.baseurl;

  //     const browser = await chromium.launch({ headless: true });
  //     const context = await browser.newContext();
  //     const page = await context.newPage();
  //     await page.goto(baseurl);
  //     const content = await page.innerText('body');
  //     //Now clean text content
  //     const cleanedText = cleanUpTextContent(content);
  //     await page.close();
  //     await context.close();
  //     await browser.close();
  //     brandVoice = cleanedText;
  //     type = 'URL';
  //   } catch (error) {
  //     console.log('Error scrapping url', error.message);
  //     return res.status(404).json({ message: 'URL not found' });
  //   }
  // } else {
  //   brandVoice = req.body.content;
  //   type = 'TEXT';
  // }
  let user;
  try {
    user = await db.user.findOne({ where: { id: req.body.userId } });
    let result = await db.brand_voice.create({
      userId: user?.id,
      name: req.body.name,
      voiceContentFilePath: req.body.path,
      voiceContentUrl: req.body.baseurl,
      voiceType: type,
      voiceContentText: req.body.content,
      brandVoice: brandVoice
    });
    return res.status(200).json({
      message: 'Brand voice added successfully',
      result: result.dataValues
    });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'storeBrandVoice' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error Storing brand voice'
      }
    );
    return res.status(400).json({ message: 'Error adding Brand voice' });
  }
};

export const getBrandVoice = async (req, res) => {
  let user, userId;
  try {
    userId = req.query.userId;
    user = await db.user.findOne({ where: { id: userId } });

    let result = await db.brand_voice.findAll({
      where: {
        userId: user?.id,
        deletedAt: { [db.Sequelize.Op.eq]: null }
      },
      order: [['createdAt', 'DESC']]
    });
    return res.status(200).json(result);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getBrandVoice' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error getting brand voice'
      }
    );
    return res.status(400).json({ message: 'Error getting Brand voice' });
  }
};

export const deleteBrandVoice = async (req, res) => {
  try {
    const deletedCount = await db.brand_voice.update({ deletedAt: new Date() }, { where: { id: req.query.id } });

    if (deletedCount === 0) {
      return res.status(404).json({ message: 'Entity not found' });
    }

    return res.status(200).json({ message: 'Entity deleted successfully' });
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'deleteBrandVoice' },
      {
        developerError: 'Error deleting brand voice'
      }
    );
    return res.status(500).json({ message: 'An error occurred while deleting the entity' });
  }
};

function cleanUpTextContent(text) {
  // Remove extra whitespace and irrelevant text using regular expressions
  const cleanedText = text.replace(/\s+/g, ' ').trim();
  return cleanedText;
}

export const updateBrandVoice = async (req, res) => {
  let brandVoice = req.body.content;
  let type = 'TEXT';
  let user, userId;
  try {
    userId = req.body.userId;
    user = await db.user.findOne({ where: { id: userId } });
    await db.brand_voice.update(
      {
        userId: user?.id,
        name: req.body.name,
        voiceContentFilePath: req.body.path,
        voiceContentUrl: req.body.baseurl,
        voiceType: type,
        voiceContentText: req.body.content,
        brandVoice: brandVoice
      },
      { where: { id: req.body.id } }
    );
    return res.status(200).json({ message: 'Brand voice Updated successfully' });
  } catch (err) {
    await sendErrorToDiscord(
      { err, methodName: 'updateBrandVoice' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error updating brand voice'
      }
    );
    return res.status(400).json({ message: 'Error updating Brand voice' });
  }
};

// export const analyzeBrandVoice = async (req, res) => {
//   let text = '';
//   let url = '';
//   let type;
//   // if (req.body.inputType == 'webUrl') {
//   //   try {
//   //     let baseurl = req.body.baseurl;
//   //     const browser = await chromium.launch({ headless: true });
//   //     const context = await browser.newContext();
//   //     const page = await context.newPage();
//   //     await page.goto(baseurl);
//   //     const content = await page.innerText('body');
//   //     //Now clean text content
//   //     const cleanedText = cleanUpTextContent(content);
//   //     await page.close();
//   //     await context.close();
//   //     await browser.close();
//   //     brandVoice = cleanedText;
//   //     type = 'URL';
//   //   } catch (error) {
//   //     console.log('Error scrapping url', error.message);
//   //     return res.status(400).json({ message: 'Error scrapping url' });
//   //   }
//   // } else if (req.body.inputType == 'sampleText') {
//   //   brandVoice = req.body.content;
//   //   type = 'TEXT';
//   // } else {
//   //   try {
//   //     if (req.files.file[0].mimetype == 'text/plain') {
//   //       const fileContent = fs.readFileSync(req.files.file[0].path, 'utf8');
//   //       brandVoice = fileContent;
//   //     } else {
//   //       splitPages: false;
//   //       const loader = new PDFLoader(req.files.file[0].path, {});

//   //       const docs = await loader.load();
//   //       brandVoice = docs.map((doc) => doc.pageContent).join('\n\n');
//   //     }
//   //   } catch (err) {
//   //     console.log('Error reading file', err.message);
//   //     return res.status(400).json({ message: 'Error reading file' });
//   //   }
//   // }

//   if (req.body.links) {
//     const urls = JSON.parse(req.body.links);
//     url += urls.join('\n\n');
//   }

//   // Process texts
//   if (req.body.texts) {
//     const texts = JSON.parse(req.body.texts);
//     text += texts.join('\n\n');
//     type = 'TEXTS';
//   }

//   // Process files
//   // if (req.files && Object.keys(req.files).length > 0) {
//   //   for (const key in req.files) {
//   //     const file = req.files[key];
//   //     if (file.mimetype === 'text/plain') {
//   //       const fileContent = fs.readFileSync(file.path, 'utf8');
//   //       brandVoice += fileContent;
//   //     } else {
//   //       const loader = new PDFLoader(file.path, {});
//   //       const docs = await loader.load();
//   //       brandVoice += docs.map((doc) => doc.pageContent).join('\n\n');
//   //     }
//   //   }
//   //   type = type || 'FILES';
//   // }

//   let completion_open_4o;

//   try {
//     let message = await openai.chat.completions.create({
//       messages: [
//         {
//           role: 'user',
//           content: `${brandVoiceStep1Prompt}\n\n
//           Data:   ${text}
//           URL: ${url}
//         `
//         }
//       ],

//       model: 'gpt-4o',

//       max_tokens: 3000

//       // temperature: 0.7
//     });

//     completion_open_4o = await openai.chat.completions.create({
//       messages: [
//         {
//           role: 'user',
//           content: `${brandVoiceStep2Prompt}
//           Reference content: ${message.choices[0].message.content}
//         `
//         }
//       ],

//       model: 'gpt-4o',

//       max_tokens: 3000

//       // temperature: 0.7
//     });
//   } catch (err) {
//     await sendErrorToDiscord(
//       { err, methodName: 'analyzeBrandVoice' },
//       {
//         developerError: 'Error analysing BrandVoice'
//       }
//     );
//     return res.status(400).json({ message: 'Error creating BrandVoice' });
//   }

//   let result = completion_open_4o.choices[0].message.content;
//   return res.status(200).json({
//     message: 'Brand voice added successfully',
//     analyzedVoice: result,
//     name: req.body.name
//   });
// };

export const analyzeBrandVoice = async (req, res) => {
  let text = '';
  let url = '';
  let fileContent = '';
  let type;

  // Process links
  if (req.body.links) {
    const urls = JSON.parse(req.body.links);
    url += urls.join('\n\n');
  }

  // Process texts
  if (req.body.texts) {
    const texts = JSON.parse(req.body.texts);
    text += texts.join('\n\n');
    type = 'TEXTS';
  }

  // Process files
  if (req.files && Object.keys(req.files).length > 0) {
    for (const key in req.files) {
      const file = req.files[key];
      try {
        if (file.mimetype === 'text/plain') {
          fileContent += fs.readFileSync(file.path, 'utf8');
        } else if (file.mimetype === 'application/pdf') {
          const loader = new PDFLoader(file.path, {});
          const docs = await loader.load();
          fileContent += docs.map((doc) => doc.pageContent).join('\n\n');
        }
      } catch (error) {
        console.error(`Error processing file ${file.originalname}:`, error);
      }
    }
    type = type || 'FILES';
  }

  let completion_open_4o;

  try {
    let message = await openai.chat.completions.create({
      messages: [
        {
          role: 'user',
          content: `${brandVoiceStep1Prompt}\n\nData: ${text}\nURL: ${url}\nFiles: ${fileContent}`
        }
      ],
      model: 'gpt-4o',
      max_tokens: 3000
    });

    completion_open_4o = await openai.chat.completions.create({
      messages: [
        {
          role: 'user',
          content: `${brandVoiceStep2Prompt}\nReference content: ${message.choices[0].message.content}`
        }
      ],
      model: 'gpt-4o',
      max_tokens: 3000
    });
  } catch (err) {
    await sendErrorToDiscord(
      { err, methodName: 'analyzeBrandVoice' },
      { developerError: 'Error analyzing BrandVoice' }
    );
    return res.status(400).json({ message: 'Error creating BrandVoice' });
  }

  let result = completion_open_4o.choices[0].message.content;
  return res.status(200).json({
    message: 'Brand voice added successfully',
    analyzedVoice: result,
    name: req.body.name
  });
};

export const getOneBrandVoice = async (req, res) => {
  let user, userId, voiceId;
  try {
    userId = req.query.userId;
    voiceId = req.query.voiceId;
    user = await db.user.findOne({ where: { id: userId } });

    let result = await db.brand_voice.findOne({
      where: {
        id: voiceId,
        deletedAt: { [db.Sequelize.Op.eq]: null }
      },
      order: [['createdAt', 'DESC']]
    });
    return res.status(200).json(result);
  } catch (err) {
    await sendErrorToDiscord(
      { error: err, methodName: 'getBrandVoice' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error getting brand voice'
      }
    );
    return res.status(400).json({ message: 'Error getting Brand voice' });
  }
};
