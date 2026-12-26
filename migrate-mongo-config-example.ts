// In this file you can configure migrate-mongo.
// Local runs use the MONGO_MIGRATION_* variables (.env and docker-compose.yaml).
// The deploy workflow (aws.yml) replaces the uppercase placeholders with sed, so
// do not use those words anywhere else in this file.
const config = {
    mongodb: {
        // Change (or review) the url to your MongoDB:
        url: process.env.MONGO_MIGRATION_URL || "MONGODB_URI",

        // Change this to your database name:
        databaseName: process.env.MONGO_MIGRATION_DB || "MONGODB_NAME",

        options: {
            //   connectTimeoutMS: 3600000, // increase connection timeout to 1 hour
            //   socketTimeoutMS: 3600000, // increase socket timeout to 1 hour
        },
    },

    // The migrations dir, can be an relative or absolute path. Only edit this when really necessary.
    migrationsDir: "migrations",

    // The mongodb collection where the applied changes are stored. Only edit this when really necessary.
    changelogCollectionName: "changelog",
    novu_api_key: "NOVU_API_KEY",
};

export default config;
