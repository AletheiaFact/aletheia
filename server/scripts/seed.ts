import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import { UsersService } from "../users/users.service";
import loadConfig from "../configLoader";
import { WinstonLogger } from "../winstonLogger";
import { seedSampleData } from "./seed-sample-data";

async function initApp() {
    const options = loadConfig();

    const logger = new WinstonLogger();
    const app = await NestFactory.create<NestExpressApplication>(
        AppModule.register(options)
    );

    logger.log(`AppModule loaded`);

    // Same as main.ts: a failed side call (Novu without a key) must not stop the seed.
    process.on("unhandledRejection", (reason: any) => {
        logger.error(`Unhandled rejection: ${reason?.message ?? reason}`);
    });

    const configService = app.get(ConfigService);
    const userService = await app.resolve(UsersService);
    const users = configService.get<any>("users");

    const seedSingleUser = async (
        userData: Record<string, any>,
        password: string
    ): Promise<any> => {
        return userService
            .register({ ...userData, password })
            .then(async (user) => {
                logger.log(`${userData.email} seeded`);
                return user;
            })
            .catch((e: any): null => {
                logger.error("error", e);
                logger.log(`Error while seeding ${userData.email}`);
                return null;
            });
    };
    // Using await Promise.all to force loop to finish before continuing
    await Promise.all(
        users.map(async (userData: Record<string, any>) =>
            seedSingleUser(userData, userData.password)
        )
    );

    // Opt-in: CI and Cypress seed users only.
    if (process.env.SEED_SAMPLE_DATA === "true") {
        await seedSampleData(app, users, (message) => logger.log(message));
    }

    logger.log("Seed is finished");
    await app.close();
}

initApp().catch((error) => {
    console.error(error);
    process.exit(1);
});
