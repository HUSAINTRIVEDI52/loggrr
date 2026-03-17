import { sendErrorToDiscord } from '../middleware/discord-error-handler.js';
import db from '../models/index.js';
import { marked } from 'marked';
import HTMLtoDOCX from 'html-to-docx';

//This code is for fetching all blogs bu userId
export const getBlogs = async (req, res) => {
  let user;
  try {
    const userId = req.query.id;
    user = await db.user.findOne({ where: { id: userId } });
    const blogs = await db.blog.findAll({
      where: { userId: user?.id, deletedAt: { [db.Sequelize.Op.eq]: null } },
      order: [['createdAt', 'DESC']]
    });
    const drafts = await db.draft.findAll({
      where: { userId: user?.id, deletedAt: { [db.Sequelize.Op.eq]: null } },
      order: [['createdAt', 'DESC']]
    });
    res.status(200).json({ blogs, drafts });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'getBlogs' },
      {
        id: user?.id,
        email: user?.email,
        developerError: 'Error getting all blogs'
      }
    );
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
//This code is for fetching single blog
export const getBlog = async (req, res) => {
  try {
    const blogData = await db.blog.findOne({ where: { id: req.query.blogId } });

    if (!blogData) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const blog = blogData.get({ plain: true });

    const persona = blog.aiPersona 
      ? await db.ai_persona.findOne({ where: { id: blog.aiPersona } })
      : null;
    const voice = blog.brandVoice 
      ? await db.brand_voice.findOne({ where: { id: blog.brandVoice } })
      : null;

    blog.aiPersona = persona ? persona.name : 'N/A';
    blog.brandVoice = voice ? voice.name : 'N/A';

    res.status(200).json(blog);
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'getBlog' },
      {
        developerError: `Error getting blog ${req.query.blogId}`
      }
    );
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

//This code is for editing blog
export const editBlog = async (req, res, next) => {
  try {
    const { content } = req.body;
    const id = req.params.id;

    const blog = await db.blog.findByPk(id);
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }
    blog.content = content;
    await blog.save();

    return res.status(200).json({ message: 'Blog updated successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'editBlog' },
      {
        developerError: `Error editing blog ${req.params.id}`
      }
    );
    return res.status(400).json({ error: 'Error updating blog' });
  }
};

//This code is for deleting blog
export const deleteBlog = async (req, res, next) => {
  try {
    const blog = await db.blog.findByPk(req.query.id);
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    await blog.update({ deletedAt: new Date() });

    return res.status(200).json({ message: 'Blog deleted successfully' });
  } catch (error) {
    await sendErrorToDiscord(
      { error, methodName: 'deleteBlog' },
      {
        developerError: `Error deleting blog ${req.query.id}`
      }
    );
    return res.status(400).json({ error: 'Error deleting blog' });
  }
};

export const downloadBlog = async (req, res) => {
  try {
    const { id, format } = req.query;
    
    // Find the blog
    const blog = await db.blog.findByPk(id);
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    // Check ownership if needed (assuming user is authenticated via middleware)
    if (req.user && blog.userId !== req.user.id) {
       return res.status(403).json({ error: 'Unauthorized' });
    }

    // Combine content array into single string
    let content = Array.isArray(blog.content) ? blog.content.join('\n') : blog.content;
    const filename = (blog.title || 'blog').replace(/[^a-z0-9]/gi, '_').toLowerCase();

    if (format === 'markdown') {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.md"`);
      res.setHeader('Content-Type', 'text/markdown');
      return res.send(content);

    } else if (format === 'html') {
      const htmlContent = marked(content);
      const fullHtml = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${blog.title}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Merriweather:wght@300;400;700&display=swap" rel="stylesheet">
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            body { 
              font-family: 'Merriweather', Georgia, serif;
              font-size: 18px;
              line-height: 1.75; 
              color: #1a1a1a; 
              background: #ffffff;
              padding: 0;
              margin: 0;
              -webkit-font-smoothing: antialiased;
              -moz-osx-font-smoothing: grayscale;
            }
            
            .container {
              max-width: 680px;
              margin: 0 auto;
              padding: 60px 24px 100px;
            }
            
            h1 { 
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 42px;
              font-weight: 700;
              line-height: 1.2;
              color: #000000;
              margin-bottom: 24px;
              letter-spacing: -0.02em;
            }
            
            h2 { 
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 32px;
              font-weight: 600;
              line-height: 1.3;
              color: #000000;
              margin-top: 48px;
              margin-bottom: 16px;
              letter-spacing: -0.01em;
            }
            
            h3 { 
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 24px;
              font-weight: 600;
              line-height: 1.4;
              color: #000000;
              margin-top: 36px;
              margin-bottom: 12px;
            }
            
            h4 { 
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 20px;
              font-weight: 600;
              line-height: 1.5;
              color: #1a1a1a;
              margin-top: 28px;
              margin-bottom: 10px;
            }
            
            p { 
              margin-bottom: 28px;
              font-size: 18px;
              line-height: 1.75;
              color: #1a1a1a;
            }
            
            a { 
              color: #0066cc;
              text-decoration: underline;
              text-decoration-thickness: 1px;
              text-underline-offset: 2px;
              transition: color 0.2s ease;
            }
            
            a:hover { 
              color: #004999;
            }
            
            strong, b {
              font-weight: 700;
              color: #000000;
            }
            
            em, i {
              font-style: italic;
            }
            
            code { 
              background: #f4f4f5;
              color: #e93d82;
              padding: 3px 6px;
              border-radius: 4px;
              font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
              font-size: 0.9em;
              font-weight: 500;
            }
            
            pre { 
              background: #1e1e1e;
              color: #d4d4d4;
              padding: 20px 24px;
              border-radius: 8px;
              overflow-x: auto;
              margin: 32px 0;
              line-height: 1.6;
              border: 1px solid #333;
            }
            
            pre code {
              background: transparent;
              color: inherit;
              padding: 0;
              font-size: 15px;
              font-weight: 400;
            }
            
            blockquote { 
              border-left: 3px solid #000000;
              margin: 32px 0;
              padding-left: 24px;
              color: #4a4a4a;
              font-style: italic;
              font-size: 19px;
              line-height: 1.7;
            }
            
            blockquote p {
              margin-bottom: 12px;
            }
            
            img { 
              max-width: 100%;
              height: auto;
              border-radius: 4px;
              margin: 32px 0;
              display: block;
            }
            
            ul, ol { 
              margin: 24px 0;
              padding-left: 28px;
            }
            
            li { 
              margin-bottom: 12px;
              line-height: 1.75;
              padding-left: 8px;
            }
            
            ul li {
              list-style-type: disc;
            }
            
            ol li {
              list-style-type: decimal;
            }
            
            hr {
              border: none;
              border-top: 1px solid #e5e5e5;
              margin: 48px 0;
            }
            
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 32px 0;
              font-size: 16px;
            }
            
            th, td {
              border: 1px solid #e5e5e5;
              padding: 12px 16px;
              text-align: left;
            }
            
            th {
              background: #f9f9f9;
              font-weight: 600;
              font-family: 'Inter', sans-serif;
            }
            
            @media (max-width: 768px) {
              .container {
                padding: 40px 20px 80px;
              }
              
              h1 {
                font-size: 34px;
              }
              
              h2 {
                font-size: 28px;
              }
              
              h3 {
                font-size: 22px;
              }
              
              body, p {
                font-size: 17px;
              }
            }
          </style>
        </head>
        <body>
          <div class="container">
            ${htmlContent}
          </div>
        </body>
        </html>
      `;
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.html"`);
      res.setHeader('Content-Type', 'text/html');
      return res.send(fullHtml);

    } else if (format === 'docx') {
      const htmlContent = marked(content);
      // html-to-docx takes html string and returns a buffer
      // basic styles
      const fullHtml = `
        <!DOCTYPE html>
        <html>
          <body>
            ${htmlContent}
          </body>
        </html>
      `;
      const fileBuffer = await HTMLtoDOCX(fullHtml, null, {
        table: { row: { cantSplit: true } },
        footer: true,
        pageNumber: true,
      });

      res.setHeader('Content-Disposition', `attachment; filename="${filename}.docx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      return res.send(fileBuffer);

    } else {
      return res.status(400).json({ error: 'Invalid format. Supported formats: markdown, html, docx' });
    }

  } catch (error) {
    console.error('Download error:', error);
    await sendErrorToDiscord(
      { error, methodName: 'downloadBlog' },
      { developerError: `Error downloading blog ${req.query.id}` }
    );
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const blogController = {
  editBlog: editBlog,
  getBlog: getBlog,
  getBlogs: getBlogs,
  deleteBlog: deleteBlog,
  downloadBlog: downloadBlog
};
