// Makes somebody a moderator, an admin, or an ordinary user again:
//
//   npm run role -- <username> <User|Moderator|Admin>
//
// Nothing in the app or its API can grant a role, so that a stolen account
// cannot promote itself. This runs against the database in server/.env.
require('dotenv').config({ path: require('path').join(__dirname, '../.env'), quiet: true });
const mongoose = require('mongoose');
const User = require('../models/User');
const { normalizeUsername } = require('../utils/validators');

const ROLES = User.schema.path('role').enumValues;

const run = async () => {
  const [name, role] = process.argv.slice(2);
  const username = normalizeUsername(name).replace(/^@/, '');
  if (!username || !ROLES.includes(role)) {
    console.error(`Usage: npm run role -- <username> <${ROLES.join('|')}>`);
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const before = await User.findOneAndUpdate({ username }, { $set: { role } }).select('role');
  if (before) console.log(`@${username}: ${before.role} -> ${role}`);
  else {
    console.error(`There is no @${username} in this database.`);
    process.exitCode = 1;
  }
};

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
