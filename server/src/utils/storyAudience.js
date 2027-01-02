const Friendship = require('../models/Friendship');
const User = require('../models/User');
const { isBlocked } = require('./userBlocks');

const COMMUNITY_ROLES = Object.freeze([
  'student',
  'parent',
  'university',
  'employee',
  'admin',
]);

const ROLE_AUDIENCE = Object.freeze({
  student: 'students',
  parent: 'guardians',
  university: 'universities',
  employee: 'employees',
});

const ADMIN_AUDIENCES = new Set([
  'students',
  'guardians',
  'universities',
  'employees',
  'allEligible',
]);

function friendIds(user) {
  return Friendship.find({
    status: 'accepted',
    $or: [{ requester: user }, { recipient: user }],
  })
    .select('requester recipient')
    .lean()
    .then((rows) => rows.map((row) =>
      String(row.requester) === String(user) ? row.recipient : row.requester));
}

function publicationAudienceFor(role, body = {}) {
  if (role === 'admin') {
    const requested = body.audience == null ? 'students' : body.audience;
    return ADMIN_AUDIENCES.has(requested) ? requested : null;
  }

  if (!ROLE_AUDIENCE[role]) return null;
  return body.audience == null ? 'allEligible' : null;
}

function audienceFilter(user) {
  const role = user?.role;
  if (!COMMUNITY_ROLES.includes(role)) return { _id: null };

  const clauses = [
    { audience: 'allEligible' },
    // Stories created before audience targeting remain visible to eligible users.
    { audience: { $exists: false } },
  ];
  if (ROLE_AUDIENCE[role]) clauses.unshift({ audience: ROLE_AUDIENCE[role] });
  if (role === 'admin' && user._id) clauses.unshift({ author: user._id });
  return { $or: clauses };
}

function storyAudienceAllows(user, story) {
  if (!COMMUNITY_ROLES.includes(user?.role)) return false;
  if (user.role === 'admin' && String(story.author) === String(user._id)) {
    return true;
  }
  if (story.audience == null || story.audience === 'allEligible') return true;
  return story.audience === ROLE_AUDIENCE[user.role];
}

async function canReadStory(user, storyOrAuthor, session = null) {
  const isStory = storyOrAuthor != null &&
      typeof storyOrAuthor === 'object' && 'author' in storyOrAuthor;
  const author = isStory ? storyOrAuthor.author : storyOrAuthor;
  if (!author || !COMMUNITY_ROLES.includes(user?.role)) return false;
  if (isStory && !storyAudienceAllows(user, storyOrAuthor)) return false;
  if (await isBlocked(user._id, author)) return false;

  return Boolean(await User.exists({
    _id: author,
    role: { $in: COMMUNITY_ROLES },
    isActive: true,
  }).session(session));
}

module.exports = {
  COMMUNITY_ROLES,
  ROLE_AUDIENCE,
  ADMIN_AUDIENCES,
  friendIds,
  audienceFilter,
  publicationAudienceFor,
  storyAudienceAllows,
  canReadStory,
};
