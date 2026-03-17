import OpenAI from 'openai';
const openai = new OpenAI({ apiKey: process.env.OPENAIKEY });

export const titleSuggestion = async (title) => {
  let systemPrompt = `You are an expert SEO strategist and content marketing specialist.  
Your job is to generate trending, SEO-optimized blog topic ideas related to a given blog title.  
Always ensure that:
- The suggested topics are relevant to the given title.  
- They are optimized for search engines (include long-tail keywords, popular search phrases, and trending queries).  
- They cover diverse but related angles to the original blog, so the new blog adds value without being duplicate.  
- Suggestions are concise (headline-style), engaging, and suitable for blog content.  
- Provide 3 suggestions ranked by potential SEO impact.
- Output should be in format of array and there should not be any thing else other than array`;

  let userPrompt = `I have written a blog with the title: "${title}".  
Suggest 3 related, SEO-optimized, trending blog topics that I can use for my next blog.  
Make sure they are engaging, include popular search terms, and are not duplicates of the original title.
`;
  let response = await openai.chat.completions.create({
    messages: [
      { role: 'assistant', content: systemPrompt },
      {
        role: 'user',
        content: userPrompt
      }
    ],

    model: 'gpt-4o',

    max_tokens: 3000

    // temperature: 0.7
  });

  let suggestion = response.choices[0].message.content;
  return suggestion;
};
