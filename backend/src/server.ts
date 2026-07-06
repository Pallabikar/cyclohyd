import app from "./app";
import { env } from "./config/env";
import { connectDB } from "./config/db";

const startServer = async () => {
  try {
    // Connect to database (terminates on failure)
    await connectDB();

    // Start Express server
    app.listen(env.PORT, () => {
      console.log(
        `🚀 CycloHyd Backend Server successfully started on port ${env.PORT} in ${env.NODE_ENV} mode`
      );
    });
  } catch (error) {
    console.error(
      `Fatal error during server startup: ${error instanceof Error ? error.message : error}`
    );
    process.exit(1);
  }
};

startServer();
