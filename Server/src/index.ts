import { app } from "./app.js";
import { env } from "./constants.js";
import { prisma } from "./db/prisma.js";

async function startServer(): Promise<void> {
    try {
        await prisma.$connect();
        console.log("Connected to PostgreSQL via Prisma");

        const server = app.listen(env.PORT, () => {
            console.log(`Cal.Co API running on http://localhost:${env.PORT}/api/v1`);
        });

        // Graceful shutdown when stopping the terminal (Ctrl + C)
        const shutdown = async () => {
            console.log("\nShutting down server...");
            server.close(async () => {
                await prisma.$disconnect();
                process.exit(0);
            });
        };

        process.on("SIGINT", shutdown);
        process.on("SIGTERM", shutdown);
    } catch (error) {
        console.error("Failed to start server:", error);
        await prisma.$disconnect();
        process.exit(1);
    }
}

startServer();