import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as MicrosoftStrategy } from 'passport-microsoft';
import db from '../models/index.js';

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: '/google/callback'
    },
    async (accessToken, refreshToken, profile, cb) => {
      // Find or create a user based on the Google profile
      const user = await db.user.findOne({
        where: { email: profile.emails[0].value }
      });
      if (!user) {
        // Create a new user if not found

        const newUser = await db.user.create({
          username: profile.displayName,
          email: profile.emails[0].value,
          profilePhoto: '',
          password: null // No password for Google login
        });
        let isNewUser = true;

        return cb(null, newUser, { isNewUser });
      }
      return cb(null, user, { isNewUser: false });
    }
  )
);
passport.use(
  new MicrosoftStrategy(
    {
      clientID: process.env.MICROSOFT_CLIENT_ID,
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
      callbackURL: '/auth/microsoft/redirect',
      scope: ['user.read']
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const user_outlook = await db.user.findOne({
          where: { email: profile.emails[0].value }
        });
        if (!user_outlook) {
          // Create a new user if not found

          const newUser = await db.user.create({
            username: profile.displayName,
            email: profile.emails[0].value,
            // profilePhoto: profile.photos[0].value,
            password: null // No password for Google login
          });
          let isNewUser = true;

          return done(null, newUser, { isNewUser });
        }
        return done(null, user_outlook, { isNewUser: false });
      } catch (error) {
        done(error);
      }
    }
  )
);

// Serialize user into the sessions
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from the sessions
passport.deserializeUser(async (id, done) => {
  try {
    const user = await db.user.findByPk(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});

export default passport;
