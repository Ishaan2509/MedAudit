// Vercel serverless entry: the whole Express API runs as one function. vercel.json rewrites /api/v1/* here.
import app from "../backend/src/app.ts";
export default app;
