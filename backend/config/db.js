const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const DATA_FILE = path.join(__dirname, "..", "db.json");

function readDbFile() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    return {
      users: [],
      rooms: [],
      tenants: [],
      payments: [],
      grievances: [],
      emergencyAlerts: [],
      menus: {},
      attendances: [],
      feedbacks: [],
    };
  }
}

function writeDbFile(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function toJsonDoc(document) {
  if (!document || typeof document !== "object") return document;
  if (document._id && !document.id) {
    document.id = document._id.toString();
  }
  return document;
}

function normalizeId(item) {
  return String(item?.id ?? item?._id ?? "");
}

function matchesQuery(item, query = {}) {
  const entries = Object.entries(query || {});

  if (entries.length === 0) return true;

  return entries.every(([key, value]) => {
    if (value === undefined) return true;

    if (value && typeof value === "object" && !Array.isArray(value)) {
      if (value.$in) return value.$in.some((entry) => item[key] === entry);
      if (value.$ne) return item[key] !== value.$ne;
      if (value.$gt) return item[key] > value.$gt;
      if (value.$gte) return item[key] >= value.$gte;
      if (value.$lt) return item[key] < value.$lt;
      if (value.$lte) return item[key] <= value.$lte;
      if (value.$regex) {
        return new RegExp(value.$regex, value.$options || "i").test(item[key]);
      }
    }

    return item[key] === value || String(item[key]) === String(value);
  });
}

function createJsonModel(collectionName) {
  return {
    find: async (query = {}) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      return collection
        .filter((item) => matchesQuery(item, query))
        .map(toJsonDoc);
    },
    findOne: async (query = {}) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      return collection.find((item) => matchesQuery(item, query)) || null;
    },
    findById: async (id) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      return (
        collection.find((item) => normalizeId(item) === String(id)) || null
      );
    },
    create: async (docData) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      const nextDoc = {
        ...(docData || {}),
        id:
          docData?.id ||
          docData?._id ||
          `local-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      };
      collection.push(nextDoc);
      db[collectionName] = collection;
      writeDbFile(db);
      return nextDoc;
    },
    findByIdAndUpdate: async (id, updateData, options = { new: true }) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      const index = collection.findIndex(
        (item) => normalizeId(item) === String(id),
      );

      if (index === -1) return null;

      collection[index] = { ...collection[index], ...updateData };
      db[collectionName] = collection;
      writeDbFile(db);
      return options.new === false ? collection[index] : collection[index];
    },
    findOneAndUpdate: async (query, updateData, options = { new: true }) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      const index = collection.findIndex((item) => matchesQuery(item, query));

      if (index === -1) return null;

      collection[index] = { ...collection[index], ...updateData };
      db[collectionName] = collection;
      writeDbFile(db);
      return options.new === false ? collection[index] : collection[index];
    },
    findByIdAndDelete: async (id) => {
      const db = readDbFile();
      const collection = db[collectionName] || [];
      const filtered = collection.filter(
        (item) => normalizeId(item) !== String(id),
      );
      db[collectionName] = filtered;
      writeDbFile(db);
      return true;
    },
    getDbMode: () => "json",
  };
}

// Connect to MongoDB using the environment variable
async function connectDB() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.warn(
      "⚠️ MONGODB_URI is not defined. Falling back to local JSON database.",
    );
    return false;
  }

  try {
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 1500,
    });
    console.log("🚀 Successfully connected to MongoDB database!");
    return true;
  } catch (error) {
    console.warn(
      "⚠️ Could not connect to MongoDB. Falling back to local JSON database.",
    );
    return false;
  }
}

/**
 * Helper to create a unified data interface model.
 * Retained the wrapper structure so the rest of your application code
 * doesn't break if it expects makeModel interface syntax.
 */
function makeModel(collectionName, mongooseSchema) {
  if (mongoose.connection.readyState !== 1) {
    return createJsonModel(collectionName);
  }

  const MongoModel =
    mongoose.models[collectionName] ||
    mongoose.model(collectionName, mongooseSchema);

  return {
    find: async (query = {}) => await MongoModel.find(query),
    findOne: async (query = {}) => await MongoModel.findOne(query),
    findById: async (id) => await MongoModel.findById(id),
    create: async (docData) => await MongoModel.create(docData),
    findByIdAndUpdate: async (id, updateData, options = { new: true }) => {
      return await MongoModel.findByIdAndUpdate(id, updateData, options);
    },
    findOneAndUpdate: async (query, updateData, options = { new: true }) => {
      return await MongoModel.findOneAndUpdate(query, updateData, options);
    },
    findByIdAndDelete: async (id) => await MongoModel.findByIdAndDelete(id),
    getDbMode: () => "mongodb",
  };
}

module.exports = {
  connectDB,
  makeModel,
};
