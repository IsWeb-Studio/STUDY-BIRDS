const Notification = require('../models/Notification');
const router = require('express').Router();
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const { protect, authorize } = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');
const { Story, StoryStats, StoryInteraction } = require('../models/Stories');
const rules = require('../utils/storyRules');
const upload = require('../middleware/uploadMiddleware');
const { uploadFileToCloudinary } = require('../utils/uploadToCloudinary');
const {
  COMMUNITY_ROLES,
  audienceFilter,
  publicationAudienceFor,
  canReadStory,
} = require('../utils/storyAudience');
const User = require('../models/User');
const StoryVideo = require('../models/StoryVideo');
const { blockedIds, isBlocked } = require('../utils/userBlocks');
const { parseVideo, validateVideo, uploadStoryVideo } = require('../utils/storyVideoUpload');
router.use(protect, authorize(...COMMUNITY_ROLES));
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(rateLimit({ windowMs: 60000, limit: 120, keyGenerator: req => String(req.user._id), standardHeaders: 'draft-7', legacyHeaders: false }));
const fail = (status, message) => { throw Object.assign(new Error(message), { statusCode: status }); };
// Transactions make story/edge creation and both balances commit together. MongoDB replica set required.
async function atomic(fn) {
  for (let attempt = 0; ; attempt++) {
    const session = await mongoose.startSession();
    try { let result; await session.withTransaction(async () => { result = await fn(session); }); return result; }
    catch (error) { if (error.code !== 11000 || attempt >= 3) throw error; }
    finally { await session.endSession(); }
  }
}
const statsFor = (user, session) => StoryStats.findOneAndUpdate({ user }, { $setOnInsert: { user } }, { upsert: true, new: true, session, setDefaultsOnInsert: true });
// Records a lapse once, conditionally, so it cannot overwrite a concurrent post
// and cannot extend its own recovery window by being called repeatedly. The
// pre-lapse streak is kept in lapsedStreakDays, which is what a restore returns.
const streakFieldsFor = (source) => source === 'game'
  ? { days: 'gameStreakDays', broken: 'gameBrokenStreakDays', longest: 'gameLongestStreak', at: 'lastGameAt' }
  : { days: 'streak_days', broken: 'brokenStreakDays', longest: 'longestStreak', at: 'lastStoryAt' };

const streakSourceFor = (role) => role === 'student' ? 'story' : 'game';

async function settleLapse(user, source) {
  const fields = streakFieldsFor(source);
  const now = new Date();
  const dayCount = { $ifNull: [`$${fields.days}`, 0] };
  const brokenCount = { $ifNull: [`$${fields.broken}`, 0] };
  const timestamp = { $ifNull: [`$${fields.at}`, new Date(0)] };
  const expired = {
    $and: [
      { $gt: [dayCount, 0] },
      { $gte: [{ $subtract: [now, timestamp] }, 36 * rules.HOUR] },
    ],
  };
  const legacyLapsedDays = source === 'story'
    ? { $ifNull: ['$lapsedStreakDays', 0] }
    : 0;

  // Normalize old records lazily when an account opens its streak. Missing
  // activity timestamps cannot prove an active streak, so keep the best as
  // history and clear the live count instead of showing stale days forever.
  await StoryStats.updateOne({ user }, [
    { $set: {
      [fields.days]: { $cond: [expired, 0, dayCount] },
      [fields.broken]: { $max: [brokenCount, legacyLapsedDays, { $cond: [expired, dayCount, 0] }] },
      [fields.longest]: { $max: [
        { $ifNull: [`$${fields.longest}`, 0] },
        dayCount,
        brokenCount,
        legacyLapsedDays,
      ] },
      streakRestoreMonth: { $ifNull: ['$streakRestoreMonth', '$restoreMonth'] },
      streakRestoresUsed: { $max: [
        { $ifNull: ['$streakRestoresUsed', 0] },
        { $ifNull: ['$restoreCount', 0] },
      ] },
    } },
    { $unset: ['lapsedAt', 'lapsedStreakDays', 'restoreMonth', 'restoreCount'] },
  ]);
}

router.get('/progress', asyncHandler(async (req, res) => {
  const source = streakSourceFor(req.user.role);
  await settleLapse(req.user._id, source);
  res.json(rules.progress(await StoryStats.findOne({ user: req.user._id }).lean() || {}, Date.now(), source));
}));

// The client's streakDetails() reads this; it falls back to /progress on a 404.
router.get('/streak/details', asyncHandler(async (req, res) => {
  const source = streakSourceFor(req.user.role);
  await settleLapse(req.user._id, source);
  res.json(rules.progress(await StoryStats.findOne({ user: req.user._id }).lean() || {}, Date.now(), source));
}));

// Spend one of the month's restores to bring a lapsed streak back. The cap, the
// month rollover and the restore itself are one conditional write, so two
// simultaneous requests cannot both succeed. Clients send an Idempotency-Key,
// which the /api idempotency middleware replays; the filter below is what makes
// it safe even without one.
router.post('/streak/restore', asyncHandler(async (req, res) => {
  const now = Date.now();
  const source = streakSourceFor(req.user.role);
  const fields = streakFieldsFor(source);
  await settleLapse(req.user._id, source);
  const month = rules.monthKey(now);
  const recoveryStart = new Date(now - 36 * rules.HOUR - rules.RECOVERY_WINDOW_MS);
  const lapseAt = new Date(now - 36 * rules.HOUR);
  const restored = await StoryStats.findOneAndUpdate(
    {
      user: req.user._id,
      [fields.days]: { $lte: 0 },
      [fields.broken]: { $gt: 0 },
      [fields.at]: { $gt: recoveryStart, $lte: lapseAt },
      $or: [
        { streakRestoreMonth: { $ne: month } },
        { streakRestoreMonth: month, streakRestoresUsed: { $lt: rules.RESTORE_LIMIT } },
      ],
    },
    [{ $set: {
      [fields.days]: `$${fields.broken}`,
      [fields.longest]: { $max: [`$${fields.longest}`, `$${fields.broken}`] },
      [fields.broken]: 0,
      [fields.at]: new Date(now),
      streakRestoreMonth: month,
      streakRestoresUsed: { $cond: [
        { $eq: ['$streakRestoreMonth', month] },
        { $add: [{ $ifNull: ['$streakRestoresUsed', 0] }, 1] },
        1,
      ] },
    } }],
    { new: true },
  );

  if (!restored) {
    // Fail closed, and say which precondition failed without leaking state.
    const stats = await StoryStats.findOne({ user: req.user._id }).lean() || {};
    const state = rules.restoreState(stats, now, source);
    if (state.streakRestoresRemaining <= 0) fail(409, 'استنفدت استعادات هذا الشهر');
    if (state.recoverableStreakDays <= 0) fail(409, 'لا يوجد تتابع قابل للاستعادة');
    fail(409, 'لا يمكن استعادة التتابع الآن');
  }

  res.json(rules.progress(restored.toObject(), now, source));
}));
router.put('/preferences', asyncHandler(async (req, res) => {
  const emoji = req.body?.scoreEmoji;
  if (!rules.SCORE_EMOJIS.includes(emoji)) fail(400, 'Invalid score emoji');
  // Only the cosmetic preference can change here; never accept balances from a client.
  const stats = await StoryStats.findOneAndUpdate({ user: req.user._id },
    { $set: { scoreEmoji: emoji } }, { upsert: true, new: true, runValidators: true });
  res.json(rules.progress(stats));
}));
// Small uncached snapshot for active screens; never reload images or the full feed.
router.get('/updates', asyncHandler(async (req, res) => {
  const ids = typeof req.query.ids === 'string' ? [...new Set(req.query.ids.split(','))] : [];
  if (!ids.length || ids.length > 120 || ids.some(id => !/^[a-f0-9]{24}$/i.test(id))) fail(400, 'Invalid stories');
  const stories = await Story.find({
    _id: { $in: ids },
    expiresAt: { $gt: new Date() },
    author: { $nin: await blockedIds(req.user._id) },
    ...audienceFilter(req.user),
  }).select('_id author loveCount audience')
    .populate({ path: 'author', select: '_id', match: { isActive: true, role: { $in: COMMUNITY_ROLES } } }).lean();
  const readable = stories.filter(s => s.author);
  const edges = await StoryInteraction.find({ story: { $in: readable.map(s => s._id) }, user: req.user._id }).select('story lovedAt seenAt').lean();
  const byId = new Map(edges.map(e => [String(e.story), e]));
  const stats = await StoryStats.findOne({ user: req.user._id }).lean();
  res.json({ progress: rules.progress(stats || {}), updates: readable.map(s => ({
    id: String(s._id), loveCount: s.loveCount,
    loved: !!byId.get(String(s._id))?.lovedAt, seen: !!byId.get(String(s._id))?.seenAt,
  })) });
}));
router.get('/', asyncHandler(async (req, res) => {
  const filter = {
    expiresAt: { $gt: new Date() },
    author: { $nin: await blockedIds(req.user._id) },
    ...audienceFilter(req.user),
  };
  if (req.query.before) {
    if (!/^[a-f0-9]{24}$/i.test(req.query.before)) fail(400, 'Invalid cursor');
    filter._id = { $lt: new mongoose.Types.ObjectId(req.query.before) };
  }
  const rows = await Story.aggregate([
    { $match: filter }, { $sort: { _id: -1 } },
    { $lookup: { from: User.collection.name, localField: 'author', foreignField: '_id',
      pipeline: [{ $match: { isActive: true, role: { $in: COMMUNITY_ROLES } } }, { $project: { name: 1, avatar: 1, role: 1 } }], as: 'author' } },
    { $unwind: '$author' }, { $limit: 61 },
  ]);
  const page = rows.slice(0, 60);
  const [edges, stats] = await Promise.all([
    StoryInteraction.find({ story: { $in: page.map(s => s._id) }, user: req.user._id }).select('story seenAt lovedAt').lean(),
    StoryStats.find({ user: { $in: page.map(s => s.author._id) } }).select('user total_points').lean(),
  ]);
  const balances = new Map(stats.map(s => [String(s.user), s.total_points]));
  const interactions = new Map(edges.map(e => [String(e.story), e]));
  res.json({ stories: page.filter(s => s.author).map(s => ({
    id: String(s._id), text: s.text, imageUrl: s.imageUrl, videoUrl: s.videoUrl || '', videoDuration: s.videoDuration || 0, createdAt: s.createdAt, expiresAt: s.expiresAt,
    loveCount: s.loveCount, seen: !!interactions.get(String(s._id))?.seenAt,
    loved: !!interactions.get(String(s._id))?.lovedAt,
    author: { id: String(s.author._id), name: s.author.name, avatar: s.author.avatar || '', role: s.author.role, total_points: balances.get(String(s.author._id)) || 0 },
  })), nextCursor: rows.length > 60 ? String(page.at(-1)._id) : null });
}));
router.post('/image', authorize(...COMMUNITY_ROLES), rateLimit({ windowMs: 3600000, limit: 20, keyGenerator: req => String(req.user._id) }), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file || !['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) fail(415, 'Unsupported file type');
  const media = await uploadFileToCloudinary(req.file, `story-images/${req.user._id}`);
  res.json({ imageUrl: media.url });
}));
router.post('/video', authorize(...COMMUNITY_ROLES), rateLimit({ windowMs: 3600000, limit: 10, keyGenerator: req => String(req.user._id) }), parseVideo, asyncHandler(async (req, res) => {
  validateVideo(req.file);
  const media = await uploadStoryVideo(req.file, req.user._id);
  await StoryVideo.create({ owner: req.user._id, url: media.videoUrl, duration: media.duration, expiresAt: new Date(Date.now() + 86400000) });
  res.json(media);
}));
router.post('/', authorize(...COMMUNITY_ROLES), rateLimit({ windowMs: 3600000, limit: 20, keyGenerator: req => String(req.user._id) }), asyncHandler(async (req, res) => {
  const { text = '', imageUrl = '', videoUrl = '', operationId } = req.body || {};
  const audience = publicationAudienceFor(req.user.role, req.body || {});
  if (!audience) fail(400, 'Invalid story audience');
  if (typeof operationId !== 'string' || !/^[A-Za-z0-9-]{8,100}$/.test(operationId) || typeof text !== 'string' || text.length > 1000 || typeof imageUrl !== 'string' || typeof videoUrl !== 'string' || (imageUrl && videoUrl) || (!text.trim() && !imageUrl && !videoUrl)) fail(400, 'Invalid story');
  if (imageUrl) {
    // Only accept this student's own uploaded Cloudinary images, never arbitrary URLs.
    let url; try { url = new URL(imageUrl); } catch { fail(400, 'Invalid image'); }
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || !url.pathname.startsWith(`/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`) || !url.pathname.includes(`/story-images/${req.user._id}/`)) fail(400, 'Invalid image');
  }
  const result = await atomic(async session => {
    const now = Date.now();
    const existing = await Story.findOne({ author: req.user._id, operationId }).session(session);
    if (existing) return {
      id: existing.id,
      progress: rules.progress(await statsFor(req.user._id, session), now, streakSourceFor(req.user.role)),
      awarded: 0,
    };
    const video = videoUrl ? await StoryVideo.findOne({ owner: req.user._id, url: videoUrl, expiresAt: { $gt: new Date(now) } }).session(session) : null;
    if (videoUrl && !video) fail(400, 'Upload your own video first');
    const stats = await statsFor(req.user._id, session);
    const awarded = rules.storyPostReward(stats, now, req.user.role);
    await stats.save({ session });
    const [story] = await Story.create([{ author: req.user._id, operationId, text: text.trim(), imageUrl, videoUrl,
      videoDuration: video?.duration || 0, audience, expiresAt: new Date(now + 24 * rules.HOUR) }], { session });
    return {
      id: story.id,
      progress: rules.progress(stats, now, streakSourceFor(req.user.role)),
      awarded,
    };
  });
  res.status(201).json(result);
}));
router.param('id', async (req, res, next, id) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(id)) return res.status(400).json({ message: 'Invalid story' });
    const story = await Story.findById(id).select('author').lean();
    if (story && await isBlocked(req.user._id, story.author)) return res.status(404).json({ message: 'Story unavailable' });
    next();
  } catch (error) { next(error); }
});
router.get('/:id/viewers', asyncHandler(async (req, res) => {
  const story = await Story.findOne({ _id: req.params.id, author: req.user._id,
    expiresAt: { $gt: new Date() }, deletedAt: null }).lean();
  if (!story) return res.status(404).json({ message: 'Story unavailable' });
  if (req.query.before && !mongoose.isValidObjectId(req.query.before)) fail(400, 'Invalid cursor');
  const filter = { story: story._id, seenAt: { $ne: null },
    user: { $nin: [req.user._id, ...await blockedIds(req.user._id)] } };
  const total = await StoryInteraction.countDocuments(filter);
  if (req.query.before) filter._id = { $lt: new mongoose.Types.ObjectId(req.query.before) };
  const rows = await StoryInteraction.find(filter).sort({ _id: -1 }).limit(61)
    .populate({ path: 'user', model: User, select: 'name avatar role isActive' }).lean();
  const page = rows.slice(0, 60);
  res.json({ total, nextCursor: rows.length > 60 ? String(page.at(-1)._id) : null,
    viewers: page.filter(row => row.user?.isActive).map(row => ({
      id: String(row.user._id), name: row.user.name, avatar: row.user.avatar || '',
      role: row.user.role, seenAt: row.seenAt, loved: Boolean(row.lovedAt),
    })) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  // Retain an empty tombstone so retrying an earlier publish cannot resurrect it.
  const story = await Story.findOneAndUpdate({ _id: req.params.id, author: req.user._id },
    { $set: { expiresAt: new Date(0), deletedAt: new Date() } }, { new: true });
  if (!story) return res.status(404).json({ message: 'Story unavailable' });
  const storage = require('../config/cloudinary');
  for (const [url, type, folder] of [[story.imageUrl, 'image', 'story-images'], [story.videoUrl, 'video', 'story-videos']]) {
    if (!url) continue;
    const field = type === 'image' ? 'imageUrl' : 'videoUrl';
    if (await Story.exists({ _id: { $ne: story._id }, author: req.user._id, [field]: url, deletedAt: null })) continue;
    const parsed = new URL(url);
    const marker = `/${type}/upload/`;
    const tail = parsed.pathname.split(marker)[1]?.replace(/^v\d+\//, '');
    const publicId = tail?.replace(/\.[^/.]+$/, '');
    if (parsed.hostname !== 'res.cloudinary.com' || !publicId?.startsWith(`${folder}/${req.user._id}/`)) {
      fail(503, 'Media deletion needs support');
    }
    storage.ensureCloudinaryConfigured();
    const result = await storage.cloudinary.uploader.destroy(publicId, { resource_type: type, invalidate: true });
    if (!['ok', 'not found'].includes(result.result)) fail(503, 'Media deletion pending');
  }
  if (story.videoUrl && !await Story.exists({ _id: { $ne: story._id }, videoUrl: story.videoUrl, deletedAt: null })) {
    await StoryVideo.deleteMany({ owner: req.user._id, url: story.videoUrl });
  }
  await StoryInteraction.deleteMany({ story: story._id });
  await Story.updateOne({ _id: story._id }, { $set: { text: '', imageUrl: '', videoUrl: '', loveCount: 0 } });
  res.json({ deleted: true });
}));

router.post('/:id/seen', asyncHandler(async (req, res) => {
  const story = await Story.findOne({ _id: req.params.id, expiresAt: { $gt: new Date() } }).select('author audience').lean();
  if (!story || !await canReadStory(req.user, story)) fail(404, 'Story unavailable');
  const filter = { story: req.params.id, user: req.user._id };
  const update = { $set: { seenAt: new Date() } };
  try { await StoryInteraction.updateOne(filter, update, { upsert: true }); }
  catch (error) {
    // A simultaneous first view/love may have just inserted this unique edge.
    if (error.code !== 11000) throw error;
    await StoryInteraction.updateOne(filter, update);
  }
  res.json({ seen: true });
}));
router.post('/:id/love', asyncHandler(async (req, res) => {
  const result = await atomic(async session => {
    const now = Date.now();
    const story = await Story.findOne({ _id: req.params.id, expiresAt: { $gt: new Date(now) } }).session(session);
    if (!story) fail(404, 'Story expired');
    if (!await canReadStory(req.user, story, session)) fail(404, 'Story unavailable');
    const selfLove = String(story.author) === String(req.user._id);
    const edge = await StoryInteraction.findOneAndUpdate({ story: story._id, user: req.user._id }, { $setOnInsert: { story: story._id, user: req.user._id } }, { upsert: true, new: true, session });
    const giver = await statsFor(req.user._id, session);
    if (edge.lovedAt) return { loved: true, loveCount: story.loveCount, awarded: 0, progress: rules.progress(giver, now) };
    edge.seenAt ||= new Date(now); edge.lovedAt = new Date(now); await edge.save({ session });
    let awarded = 0;
    let notification;
    if (!selfLove) {
      const owner = await statsFor(story.author, session);
      owner.total_points += 50; await owner.save({ session });
      awarded = rules.loveReward(giver, now); await giver.save({ session });
      notification = new Notification({ user: story.author, title: 'إعجاب جديد بالستوري',
        message: `أعجب ${req.user.name} بالستوري الخاص بك.`, type: 'success', category: 'community',
        link: `/student/stories/${story._id}/viewers` });
      notification.$locals.deferPush = true;
      await notification.save({ session });
    }
    story.loveCount++; await story.save({ session });
    return { loved: true, loveCount: story.loveCount, awarded, progress: rules.progress(giver, now), notification };
  });
  const { notification, ...response } = result;
  if (notification) Notification.dispatchPush(notification).catch(error => console.error('Story notification push failed:', error.message));
  res.json(response);
}));
module.exports = router;
