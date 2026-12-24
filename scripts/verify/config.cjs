// Config helper for scripts/verify/stack. Run from the checkout under test.
//
//   node config.cjs check        print ok/FAIL/warn lines; exit 1 on a FAIL
//   node config.cjs seed STATE   write STATE/seed.yaml and STATE/users.json
//
// The stack is only isolated when the app talks to the local containers, so
// `check` refuses a config.yaml whose database or Ory point elsewhere. `seed`
// copies the app's own database and Ory settings into the seed config, so
// the seeded users land where the app will look for them.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const yaml = require(path.resolve("node_modules/js-yaml"));

// The app loads .env before reading config (server/main.ts), so env(...)
// values resolve the same way here.
require(path.resolve("node_modules/dotenv")).config();

// Same substitution as server/configLoader.ts, done before parsing.
function load(file) {
    const raw = fs.readFileSync(file, "utf8").replace(
        /{\s*env\(([^,\s)]+),?\s*([^)]+)?\)\s*}/g,
        (m, name, def) => process.env[name] ?? def ?? ""
    );
    return yaml.load(raw);
}

const isLocal = (url, port) => {
    try {
        const u = new URL(url);
        return ["localhost", "127.0.0.1"].includes(u.hostname) && (!port || (u.port || "27017") === String(port));
    } catch {
        return false;
    }
};

function check() {
    const conf = load("config.yaml").services[0].conf;
    const lines = [];
    const add = (status, text) => lines.push(`${status.padEnd(5)} ${text}`);
    add(isLocal(conf.db?.connection_uri, 27017) ? "ok" : "FAIL", `config.yaml db.connection_uri is the local MongoDB (${conf.db?.connection_uri})`);
    add(conf.authentication_type === "ory" ? "ok" : "FAIL", `config.yaml authentication_type is ory (${conf.authentication_type})`);
    add(isLocal(conf.ory?.url, 4433) && isLocal(conf.ory?.admin_url, 4434) ? "ok" : "FAIL", `config.yaml ory.url and ory.admin_url are the local Kratos (${conf.ory?.url}, ${conf.ory?.admin_url})`);
    const provider = conf.captcha?.provider || "recaptcha";
    if (provider !== "none") {
        add("warn", `config.yaml captcha.provider is ${provider}: forms and review actions wait for a reCAPTCHA click. Set captcha.provider: none`);
    }
    const migrate = fs.existsSync("migrate-mongo-config.ts") ? fs.readFileSync("migrate-mongo-config.ts", "utf8") : "";
    add(/mongodb:\/\/(localhost|127\.0\.0\.1)/.test(migrate) ? "ok" : "FAIL", "migrate-mongo-config.ts migrates the local MongoDB");
    console.log(lines.join("\n"));
    process.exit(lines.some((l) => l.startsWith("FAIL")) ? 1 : 0);
}

function seed(state) {
    const app = load("config.yaml").services[0].conf;
    const doc = load("config.seed.yaml");
    const conf = doc.services[0].conf;
    conf.db = app.db;
    conf.ory = app.ory;
    conf.authentication_type = app.authentication_type;
    conf.app_affiliation = app.app_affiliation;
    const roles = ["admin", "fact-checker", "reviewer", "regular"];
    const names = { admin: "Verify Admin", "fact-checker": "Verify Checker", reviewer: "Verify Reviewer", regular: "Verify Regular" };
    const users = {};
    conf.users = roles.map((role) => {
        const user = {
            name: names[role],
            email: `verify-${role}@aletheiafact.org`,
            password: `${crypto.randomBytes(15).toString("base64url")}Aa1!`,
            sendAuthDetails: false,
            isTestUser: true,
            role: { main: role },
        };
        users[role] = { name: user.name, email: user.email, password: user.password, role };
        return user;
    });
    fs.writeFileSync(path.join(state, "seed.yaml"), yaml.dump(doc), { mode: 0o600 });
    fs.writeFileSync(path.join(state, "users.json"), JSON.stringify(users, null, 2), { mode: 0o600 });
}

const [command, arg] = process.argv.slice(2);
if (command === "check") check();
else if (command === "seed") seed(arg);
else {
    console.error("usage: node config.cjs check | seed STATE");
    process.exit(2);
}
