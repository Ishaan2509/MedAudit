// Vercel function for every /api/v1/* request. The Express app is bundled at build time
// (npm run build:api -> api/_bundle.cjs); files starting with "_" are not routes.
const bundle = require("../_bundle.cjs");
module.exports = bundle.default ?? bundle;
