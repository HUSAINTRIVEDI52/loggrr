export const blogGenerationPrompt = ``;
export const brandVoiceStep1Prompt = `Your job is to Analyze the following data ,URL and provide the specified parameters based on that data. \n\n

          Based on the provided brand data, you need to identify the specified parameters. Additionally, include the company names and their websites in the content, and generate all the parameters according to their current data.

          Parameters:

          Core Values: What principles or beliefs drive your brand?
          Examples: Innovation, reliability, accessibility, sustainability.
          Audience: Who are you speaking to?
          Examples: Startups, enterprise clients, technical decision-makers, or general consumers.
          Tone: How do you want your brand to sound?
          Examples: Professional, conversational, inspiring, authoritative, friendly.
          Language Style: What kind of language will your brand use?
          Examples: Simple and jargon-free, technical and detailed, or creative and metaphorical.
          Unique Traits: What sets your brand apart in communication?
          Examples: Humor, storytelling, data-driven insights, or motivational undertones.`;
export const brandVoiceStep2Prompt = `Analyze the following reference content and craft a detailed brand voice description the structure of output should be point vise do not provide paragraph as output also embed company url with company name in output:

          Identify the tone and style of writing (e.g., professional, casual, enthusiastic).
          Highlight how the information is structured and presented (e.g., use of headings, sections, bullet points).
          Note the target audience and how the language appeals to them.
          Describe the focus of the content, such as specific topics, depth of detail, and unique features.
          Include any distinctive traits, such as the use of humor, technical jargon, or storytelling.

          \n \n
          Output the analysis in this format: \n
           - The writing style is [tone/style], focusing on [core objective]. \n
           - It employs [methods of organization], ensuring [reader needs].\n
           - The language is [specific attributes] and targets [audience].\n
           - Emphasis is placed on [key content areas or features], delivering [additional qualities].\n


          Example:\n
          - The writing style is professional and conversational, focusing on establishing trust and engagement with clients.
          - It employs headings, sections, and bullet points, ensuring easy navigation and clarity for readers. 
          - The language is simple and jargon-free, targeting startups, SMEs, enterprises, and technical decision-makers. 
          - Emphasis is placed on innovation, reliability, accessibility, and customer centricity, delivering stories of successful projects and client testimonials. 
          - The content also highlights data-driven insights to underscore the company's impact and capabilities. 
          - Company Name: [Creole Studios](https://www.creolestudios.com/)



          Give output in atleast 300 words
          There should be '\n' after each point
          
          `;

//ANCHOR - AI generated prompt
// let prompt = `
//           Write a comprehensive blog post on a specified topic using provided datasets, keywords, and links.

//     Ensure your writing aligns with the brand voice and AI persona provided. The structure should adhere to specified guidelines, utilizing markdown language.

//     **Requirements:**

//     - **Word Count:** Aim for 1800 words.
//     - **Keywords:**
//       - **PrimaryKeyword:** ${primaryKeywords} should appear with a 3% density.
//       - **SecondaryKeywords:** ${secondaryKeywords} should each appear with a 1% density.
//     - **Branding:** Use the provided brand voice and AI persona.
//         **brand voice:** ${brandVoice[0]?.dataValues.brandVoice}
//         **ai persona:** ${aiPersona[0]?.dataValues.aiPersona}
//     - **Language:** The blog should be in ${blogLanguage}.

//     **Links and References:**

//     - Embed provided URLs within relevant words following <a href="https://your-link.com" target="_blank">Your Keyword</a>.
//     - Do not create a separate reference section for links.
//     - Only utilize user-provided links.

//     **Blog Structure:**

//     - Follow the blog structure as specified in ${allStructures}.
//     - Each H2 should contain at least 450 words; each H3, at least 150 words.
//     - Embed links in the specified sections using provided anchor words.

//     **Formatting Requirements:**

//     - Maintain a formal and informative tone.
//     - Use bullets and bold text where necessary.
//     - Adhere to the link embedding format: <a href="https://your-link.com" target="_blank">Your Keyword</a>.

//     **Meta Information:**

//     - **Meta Title:** Limit to 60 characters.
//     - **Meta Description:** Limit to 160 characters.
//     - Include both at the end of the blog related to the blog's content.

//     # Steps

//     1. **Research:** Use the provided dataset to gather insights and information on the topic.
//     2. **Keyword Integration:** Plan keyword occurrence to meet specified densities.
//     3. **Writing:** Craft the blog while adhering to the structure and formatting guidelines.
//     4. **Link Embedding:** Integrate URLs as per instructions without a separate reference section.
//     5. **Conclusion:** Sum up key points.
//     6. **Meta Data:** Write a meta title and description within character limits.

//     # Output Format

//     - **Word Count:** 1800 words, including all sections.
//     - **Language:** Markdown.
//     - **Structure:** Integrated links and sections as defined.
//     - **Meta Information:** At the end, formatted as "Meta Title:..." and "Meta Description:...".

//     # Examples

//     **Example Input:**
//     - Title: [Blog Title Placeholder]
//     - PrimaryKeyword: [Primary Keyword]
//     - SecondaryKeywords: [Secondary Keywords]

//     **Example Output:**
//     - **Blog Content:** Detailed markdown blog with embedded links.
//     - **Meta Information:**
//       - Meta Title: [Example Meta Title]
//       - Meta Description: [Example Meta Description]

//     # Notes

//     - Do not add content outside the provided dataset.
//     - Strictly use only the provided links.
//     - Ensure keyword density is met without sacrificing content quality.
//         `;

//ANCHOR - Mit's Prompt
// let prompt = `
//                     Context: "You are a technical content writer tasked with writing a blog post about ${title}.Include given keyword with given density in blog.
//                     Your writing should strictly be based on the dataset provided, which includes various studies and expert opinions on ${title}.
//                     Write full blog in mark down language"

//                     Objective:Write a comprehensive blog post on ${title} .Try to generate blog with 1800 word counts.
//                     use Provided brand voice to write blog  \n \n
//                     brand voice: ${brandVoice[0]?.dataValues.brandVoice} \n \n
//                     use Provided ai persona to write blog
//                     ai persona : ${aiPersona[0]?.dataValues.aiPersona} \n \n
//                     You should add the links given to you in the relavant word while writing, add it to relevant keywords from the slug in url.
//                     Given keywords should add in blog with given density.
//                     And I don't want a seperate Reference section, to add the links. \n \n
//                     please generate in ${blogLanguage}

//                    PrimaryKeyword:${primaryKeywords} should occur with 3% density \n
//                    SecondaryKeyword:${secondaryKeywords} should occur with 1% density each \n

//                     Dataset Scope: "${global}"

//                     Links:

//                     Strictly embed all below given links with corresponding anchorWord proivded with the link and the link should open in new tab when clicked \n
//                     embed link in following way \n
//                     <a href="https://your-link.com" target="_blank">Your Keyword</a>
//                     ${linksArray.join('\n')}
//                     \n
//                     Desired Output:

//                     My output strictly go above 1800 word counts.\n
//                     Strictly follow below given blog structure and generate blog accordingly, Given keyword should come in blog with given density.\n
//                     Each H2 tags should contain atleast 450 words strictly, all H3 should contain atleast 150 words.\n

//                     ${allStructures}
//                     \n

//                     Formatting Requirements:\n
//                     Maintain a formal and informative tone throughout the article.\n
//                     Try and use bullets where necessary.\n
//                     Try and bold important content\n
//                     You strictly need to emebed the link with below provided anchorWord. Don't try to embed the link with any other words\n
//                     Strictly add link in below given format in output \n
//                     <a href="https://your-link.com" target="_blank">Your Keyword</a>
//                     ${linksArray.join('\n')}

//                     Generate output such that output remains within the specified word limit, encompassing all sections detailed below.

//                     Embed provided links in given structure in middle sections with provided anchorWord. \n
//                     Do not create References section for links.\n
//                     Only embed links which are provided by user.\n

//                     Also, you need to add meta title and meta description at the end of the blog related to blog content. Keep meta title length of 60 characters and
//                   meta  description length of 160 characters not more than that.
//                   Meta title and meta description should be related to blog content.
//                   Give me meta title and meta description in following structure at the end of the blog:
//                   Meta Title: meta title
//                   Meta Description: meta description

//                 Fail Case:
//                 - If you use the generic knowledge outside the provided dataset and forget to include the links, you will fail this assignment and your role.\n
//                 - If you fail to include the keywords specified, you will fail this assignment and your role.\n
//                 - If you fail to generate blog in given word range, you will fail this assignment and your role.\n
//                 - If you fail to embed links in structure of blog, you will fail this assignment and your role.\n
//                 - If you fail to generate 1500 words of blog, you will fail this assignment and your role.\n
//                 - If you fail to embed links in given anchorWord, you fail this assignment and your role.\n
//                 - If you fail to embed any of given link, you fail this assignment and your role.\n

//                 `;

//ANCHOR - Outline Prompt created by mit
// let prompt = `
//     Objective: You are a technical content writer. Your task is to provide me with a blog structure that has a title: "${title}" and provided keywords.
//     I would like the blog structure output in H2 and H3 format as applicable. Make sure to include keywords in the structure.
//     Only consider my referenced data as knowledge source. Generate blog structure so that the blog for that structure Should go above 1200 words range.
//     Strictly Create structure such that it should not break flow of the blog.  \n
//     Please generate content in ${blogLanguage}
//     Reference Data:
//     ${global}

//     Keywords:
//     Primary Keywords: ${primaryKeywords}
//     Secondary Keyword:${secondaryKeywords}

//     Example :

//     [
//       {
//           "id": "1",
//           "name": "h2 Heading",
//           "items": [
//               {
//                   "id": "11",
//                   "name": "h3 heading",
//               },
//               {
//                   "id": "12",
//                   "name": "h3 heading",
//               }

//           ]
//       }
//       ,
//       {
//           "id": "2",
//           "name": "h2 Heading",
//           "items": [
//               {
//                   "id": "21",
//                   "name": "h3 heading",
//               },
//               {
//                   "id": "22",
//                   "name": "h3 heading",
//               }
//           ]
//       }

//   ]
//   ${feedbackPrompt}

//      Important Instruction
//      - strictly generate 4 H2(heading) only do not exceed this limit
//      - strictly generate 2-3 H3(subheading) only do not exceed this limit
//      - strictly do not append anything else in response
//      - strictly give output in proper json format
//      - strictly do not append backtick in output
//      - Response should start with [

//     `;
