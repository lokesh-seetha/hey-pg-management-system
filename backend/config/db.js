const mongoose = require("mongoose");

// Connect to MongoDB using the environment variable
async function connectDB() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.error(
      "❌ Error: MONGODB_URI is not defined in your environment variables.",
    );
    process.exit(1); // Exit the process if the database URI is completely missing
  }

  try {
    console.log(process.env.MONGODB_URI);
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 3000, // 3 seconds timeout
    });
    console.log("🚀 Successfully connected to MongoDB database!");
  } catch (error) {
    console.error("⚠️ Could not connect to MongoDB:", error.message);
    process.exit(1);
  }
}

/**
 * Helper to create a unified data interface model.
 * Retained the wrapper structure so the rest of your application code
 * doesn't break if it expects makeModel interface syntax.
 */
function makeModel(collectionName, mongooseSchema) {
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
