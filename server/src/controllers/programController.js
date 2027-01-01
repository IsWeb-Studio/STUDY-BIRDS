const { updateCatalog, deleteCatalog } = require('../utils/catalogRevision');
const { escapeSearch } = require('../middleware/requestSafety');
const Program = require("../models/Program");
const University = require("../models/University");
const asyncHandler = require("../utils/asyncHandler");
const { buildPaginationMeta, parsePagination } = require("../utils/queryUtils");
const { timedOperation } = require("../utils/perf");
const { clearResponseCache, getCacheGeneration } = require("../utils/responseCache");
const { buildProgramDegreeFilter } = require("../utils/programDegreeFilter");
const programLanguageAliases = require("../constants/programLanguageAliases.json");
const mongoose = require('mongoose');
const { readProgramPage } = require('../utils/programPage');
const { uploadFileToCloudinary } = require("../utils/uploadToCloudinary");

const StudyField = require('../models/StudyField');
const { categories, fieldGroups, normalize } = require('../utils/studyTaxonomy');
let taxonomyCache;
async function getTaxonomy() {
  const generation=getCacheGeneration();
  if (taxonomyCache?.generation === generation && taxonomyCache.expires > Date.now()) return taxonomyCache.promise;
  const entry={generation,expires:Date.now()+60_000};
  entry.promise=readTaxonomy().catch(error=>{if(taxonomyCache === entry)taxonomyCache=undefined;throw error;});
  taxonomyCache=entry;
  return entry.promise;
}
async function readTaxonomy() {
  const [rows, primary, additional] = await Promise.all([
    StudyField.find().select('name categoryKey updatedAt').sort({updatedAt:-1,_id:1}).lean(),
    Program.distinct('fieldOfStudy'), Program.distinct('fieldsOfStudy'),
  ]);
  const fields = fieldGroups(rows, [...primary,...additional]);
  return {categoryChoices:categories.map(({terms,...row})=>row), categories:categories.filter(row => fields.some(field => field.categoryKey === row.key)).map(({terms,...row})=>row), fields};
}
const getProgramFilterOptions = asyncHandler(async (req,res) => {
  const taxonomy = await getTaxonomy();
  const params = {...req.query}; delete params.programTitle;
  const query = await buildProgramQuery(params,taxonomy);
  const programTitles = (await Program.distinct('title',query)).filter(Boolean).sort((a,b)=>a.localeCompare(b,'ar'));
  res.json({...taxonomy, programTitles});
});
async function buildProgramQuery(params, taxonomy) {
  const query = {};
  if (params.keyword) {
    const pattern = { $regex: escapeSearch(params.keyword), $options: "i" };
    if (params.adminSearch === "true") {
      const universities = await University.find({ $or: [{ name: pattern }, { nameEn: pattern }] }).select("_id").lean();
      query.$and = [{ $or: [
        ...["title", "titleEn", "fieldOfStudy", "fieldsOfStudy", "degreeLevel", "language"].map(field => ({ [field]: pattern })),
        { university: { $in: universities.map(row => row._id) } },
      ] }];
    } else query.title = pattern;
  }

  if (params.country) {
    const matchingUniversities = await timedOperation("programs.countryUniversityLookup", () =>
      University.find({ country: params.country }).select("_id").lean()
    );
    query.university = { $in: matchingUniversities.map((item) => item._id) };
  }

  if (params.university) {
    if (!mongoose.isObjectIdOrHexString(params.university)) {
      const error = new Error('Invalid university'); error.statusCode = 400; throw error;
    }
    const university = new mongoose.Types.ObjectId(params.university);
    if (query.university) (query.$and ||= []).push({university:query.university});
    query.university = university;
  }

  if (params.degreeLevel) {
    query.degreeLevel = buildProgramDegreeFilter(params.degreeLevel);
  }

  if (typeof params.language === 'string' && params.language.trim()) {
    const language = params.language.trim();
    const canonical = Object.keys(programLanguageAliases).find(value => value.toLowerCase() === language.toLowerCase() || programLanguageAliases[value] === language) || language;
    query.language = { $in: [...new Set([canonical, programLanguageAliases[canonical]].filter(Boolean))].map(value => new RegExp(`^${escapeSearch(value)}$`, 'i')) };
  }

  if (params.fieldOfStudy) {
    const aliases = taxonomy?.fields.find(row=>normalize(row.name) === normalize(params.fieldOfStudy))?.aliases || [params.fieldOfStudy];
    query.$or = [ {fieldOfStudy:{$in:aliases}}, {fieldsOfStudy:{$in:aliases}} ];
  }

  if (params.intake) {
    query.intake = params.intake;
  }

  if (params.tuitionMin || params.tuitionMax) {
    query.tuition = {};
    if (params.tuitionMin) {
      query.tuition.$gte = Number(params.tuitionMin);
    }
    if (params.tuitionMax) {
      query.tuition.$lte = Number(params.tuitionMax);
    }
  }

  if (params.programTitle) (query.$and ||= []).push({title:params.programTitle});
  if (params.mainCategory) {
    const names = (taxonomy || await getTaxonomy()).fields.filter(row => row.categoryKey === params.mainCategory).flatMap(row => row.aliases);
    (query.$and ||= []).push({$or:[{fieldOfStudy:{$in:names}},{fieldsOfStudy:{$in:names}}]});
  }
  return query;
}

const getPrograms = asyncHandler(async (req, res) => {
  const requestStartedAt = Date.now();
  const taxonomy = await getTaxonomy();
  const query = await buildProgramQuery(req.query, taxonomy);
  const { page, limit, skip } = parsePagination(req.query, 12);
  const shouldPaginate = "page" in req.query || "limit" in req.query || req.query.paginate === "true";

  const sortMap = {
    tuition: { tuition: 1 },
    deadline: { applicationDeadline: 1 },
    popularity: { popularity: -1 },
  };

  const listQuery = Program.find(query)
    .select("title titleEn slug degreeLevel fieldOfStudy fieldsOfStudy language duration tuition partnerTuition applicationDeadline intake summary summaryEn popularity coverImage university featured createdAt updatedAt __v")
    .populate({
      path: "university",
      select: "name nameEn slug city language ranking logo tuitionRange country featured isPartnerInstitution",
      populate: { path: "country", select: "name nameAr slug code heroImage featured" },
    })
    .sort(sortMap[req.query.sortBy] || { featured: -1, createdAt: -1, _id: -1 });

  if (shouldPaginate) {
    listQuery.skip(skip).limit(limit);
  }

  const [programs, total] = await Promise.all([
    timedOperation("programs.listQuery", () => shouldPaginate
      ? readProgramPage(query, sortMap[req.query.sortBy] || { featured: -1, createdAt: -1, _id: -1 }, skip, limit)
      : listQuery.lean()),
    shouldPaginate ? timedOperation("programs.countQuery", () => Program.countDocuments(query)) : Promise.resolve(0),
  ]);

  const byName = new Map(taxonomy.fields.flatMap(row=>row.aliases.map(name=>[name,row.categoryKey])));
  const decoratedPrograms = programs.map(row=>{
    const mainCategoryKey = byName.get(row.fieldOfStudy) || 'other';
    return {...row,mainCategoryKey,mainCategoryName:taxonomy.categories.find(category=>category.key === mainCategoryKey)?.ar || ''};
  });
  res.set("X-Response-Time", `${Date.now() - requestStartedAt}ms`);

  if (shouldPaginate) {
    res.json({
      items: decoratedPrograms,
      pagination: buildPaginationMeta({ page, limit, total }),
    });
    return;
  }

  res.json(decoratedPrograms);
});

const getProgramById = asyncHandler(async (req, res) => {
  const program = await Program.findById(req.params.id).populate({
    path: "university",
    populate: { path: "country" },
  }).lean();

  if (!program) {
    res.status(404);
    throw new Error("Program not found");
  }

  // PRD 21: the same program at other universities, and related programs in
  // the same field. Title matching is exact (case-insensitive), not fuzzy.
  const escaped = String(program.title || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const [offeredAt, related] = await Promise.all([
    Program.find({ _id: { $ne: program._id }, title: new RegExp(`^${escaped}$`, "i") })
      .select("title titleEn degreeLevel tuition language duration university")
      .populate({ path: "university", select: "name nameEn city country", populate: { path: "country", select: "name nameAr" } })
      .limit(10).lean(),
    program.fieldOfStudy
      ? Program.find({ _id: { $ne: program._id }, fieldOfStudy: program.fieldOfStudy, title: { $not: new RegExp(`^${escaped}$`, "i") } })
        .select("title titleEn degreeLevel university").populate({ path: "university", select: "name nameEn" })
        .sort({ featured: -1, popularity: -1 }).limit(6).lean()
      : [],
  ]);

  res.json({ ...program, offeredAt, relatedPrograms: related });
});

const handleProgramWriteError = (res) => (error) => {
  if (['ValidationError', 'CastError'].includes(error.name)) res.status(400);
  if (error.code === 11000) res.status(409);
  throw error;
};

const createProgram = asyncHandler(async (req, res) => {
  let program;
  try {
    program = await Program.create(req.body);
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.slug) {
      const suffix = Math.random().toString(36).slice(2, 6);
      const base = req.body.slug || error.keyValue?.slug || "";
      const body = { ...req.body, slug: `${base}-${suffix}` };
      program = await Program.create(body).catch(handleProgramWriteError(res));
    } else {
      handleProgramWriteError(res)(error);
    }
  }
  clearResponseCache();
  res.status(201).json(program);
});

const updateProgram = asyncHandler(async (req, res) => {
  const program = await updateCatalog(Program, req.params.id, req.body).catch(handleProgramWriteError(res));

  if (!program) {
    res.status(404);
    throw new Error("Program not found");
  }

  clearResponseCache();
  res.json(program);
});

const deleteProgram = asyncHandler(async (req, res) => {
  if (await require('../models/Application').exists({program:req.params.id})) {
    res.status(409); throw new Error('Program has applications and cannot be deleted');
  }
  // Deployed legacy clients send a bodyless DELETE. Honor the explicit delete
  // intent, while still comparing the revision read here against the delete.
  let deletion = req.body;
  if (deletion?.expectedVersion === undefined) {
    const current = await Program.findById(req.params.id).select('__v').lean();
    if (!current) { res.status(404); throw new Error('Program not found'); }
    deletion = { ...deletion, expectedVersion: current.__v ?? 0 };
  }
  const program = await deleteCatalog(Program, req.params.id, deletion);

  if (!program) {
    res.status(404);
    throw new Error("Program not found");
  }

  clearResponseCache();
  res.json({ message: "Program deleted" });
});

const uploadProgramCover = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("Cover image is required");
  }

  const uploadResult = await uploadFileToCloudinary(req.file, "study-birds/programs");
  res.status(201).json({ url: uploadResult.url });
});

module.exports = {
  getPrograms,
  getProgramFilterOptions,
  buildProgramQuery,
  getProgramById,
  createProgram,
  updateProgram,
  deleteProgram,
  uploadProgramCover,
};
