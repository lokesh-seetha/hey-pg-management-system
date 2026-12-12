const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const mongoose = require("mongoose");

// Connect to MongoDB Atlas
async function connectDB() {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    throw new Error("MONGODB_URI is not defined in environment variables.");
  }

  try {
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("🚀 Successfully connected to MongoDB Atlas!");

    return true;
  } catch (error) {
    console.error("MongoDB Connection Error:", error.message);
    throw error;
  }
}

// Create a MongoDB model
function makeModel(collectionName, mongooseSchema) {
  if (mongoose.connection.readyState !== 1) {
    throw new Error(
      `MongoDB is not connected. Cannot initialize model: ${collectionName}`,
    );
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

    findByIdAndDelete: async (id) => {
      return await MongoModel.findByIdAndDelete(id);
    },

    getDbMode: () => "mongodb",
  };
}

module.exports = {
  connectDB,
  makeModel,
};
