const mongoose = require("mongoose");
const slugify = require("slugify");

const studyFieldSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: String,
    categoryKey: { type: String, enum: ['', ...require('../constants/studyCategories.json').map(row => row.key)], default: '' },
    description: {
      type: String,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    featured: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

studyFieldSchema.pre("validate", function setSlug(next) {
  if (this.name && (!this.slug || this.isModified("name"))) {
    this.slug =
      slugify(this.name, {
        lower: true,
        strict: true,
      }) || `study-field-${Date.now()}`;
  }

  next();
});

studyFieldSchema.index({ slug: 1 });
studyFieldSchema.index({ featured: -1, sortOrder: 1, createdAt: -1, name: 1 });
studyFieldSchema.index({ updatedAt: -1 });

module.exports = mongoose.model("StudyField", studyFieldSchema);
