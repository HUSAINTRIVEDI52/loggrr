import { configuration } from '../db.config.js';
import Sequelize from 'sequelize';
import User from '../models/user.model.js';
import Blog from './blogstore.model.js';
import Lead from './lead.model.js';
import Payment from './payment.model.js';
import Brand from './brandvoice.model.js';
import Persona from './aiPersona.model.js';
import Style from './styleGuide.model.js';
import Plans from './plans.model.js';
import UserUsage from './userUsage.model.js';
import Log from './log.model.js';
import AddOn from './addOn.model.js';
import zohoCreds from './zohoCreds.model.js';
import Draft from './draft.model.js';
import Feedback from './feedback.model.js';
import Campaign from './campaign.model.js';
import Tag from './tag.model.js';
import Otp from './otp.model.js';
// @ts-ignore
const sequelize = new Sequelize(configuration.DB, configuration.USER, configuration.PASSWORD, {
  host: configuration.HOST,
  dialect: configuration.dialect,
  logging: false
});

const db = {};

db.Sequelize = Sequelize;
db.sequelize = sequelize;
db.user = User(sequelize, Sequelize);
db.blog = Blog(sequelize, Sequelize);
db.lead = Lead(sequelize, Sequelize);
db.brand_voice = Brand(sequelize, Sequelize);
db.payment = Payment(sequelize, Sequelize);
db.ai_persona = Persona(sequelize, sequelize);
db.style_guide = Style(sequelize, sequelize);
db.plans = Plans(sequelize, Sequelize);
db.user_usages = UserUsage(sequelize, Sequelize);
db.logs = Log(sequelize, Sequelize);
db.draft = Draft(sequelize, Sequelize);
db.feedback = Feedback(sequelize, Sequelize);
db.campaign = Campaign(sequelize, Sequelize);
db.tag = Tag(sequelize, Sequelize);
db.otp = Otp(sequelize, Sequelize);
import KeywordCache from './keywordCache.model.js';
db.keyword_cache = KeywordCache(sequelize, Sequelize);

db.add_ons = AddOn(sequelize, Sequelize);
db.zohoCreds = zohoCreds(sequelize, Sequelize);
db.sequelize.sync(); // Syncing without alter: true

export default db;
