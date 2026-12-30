const User = require('../models/User');

// Aggregation stages that replace a user id with the same three public fields
// populate() would load, without a second round trip to the database.
const joinUser = (field) => [
  {
    $lookup: {
      from: User.collection.name,
      localField: field,
      foreignField: '_id',
      pipeline: [{ $project: { username: 1, 'profile.avatar': 1, 'profile.displayName': 1 } }],
      as: field,
    },
  },
  { $set: { [field]: { $ifNull: [{ $first: `$${field}` }, null] } } },
];

module.exports = { joinUser };
