import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, openSync } from "node:fs";
import { randomBytes, createHash, createCipheriv } from "node:crypto";
import { resolve } from "node:path";
const dir = resolve(".sextant.local/hosted-fixtures");
mkdirSync(dir, { recursive: true });
const password = process.env.GROWTH_TEST_PASSWORD;
if (!password || process.env.GITHUB_REF !== "refs/heads/test/growth-hosted-acceptance")
  throw new Error("Dedicated acceptance configuration required");
function file(name, data) {
  const p = resolve(dir, name);
  writeFileSync(p, data, { mode: 0o600 });
  return p;
}
function command(cmd, args) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 30e6,
  });
}
function background(cmd, args, name) {
  const log = openSync(resolve(dir, name + ".log"), "a", 0o600);
  const p = spawn(cmd, args, { detached: true, stdio: ["ignore", log, log] });
  p.unref();
  return p;
}
async function until(fn, ms = 180000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      const result = await fn();
      if (result) return result;
    } catch {
      /* Service is still starting. */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Fixture readiness timed out");
}
async function call(url, method = "GET", body, headers = {}) {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error("Fixture HTTP " + r.status);
  const text = await r.text();
  return { data: text ? JSON.parse(text) : null, headers: r.headers };
}
// Public listeners remain closed until the synthetic owners have been installed.
const proxyFile = file(
  "proxy.mjs",
  `import{createServer,request}from'node:http';import{existsSync}from'node:fs';\nfor(const [port,target]of [[2369,2368],[3301,3300]]){const s=createServer((q,r)=>{if(!existsSync(${JSON.stringify(dir)}+'/'+port+'.ready')){r.writeHead(503);return r.end('Preparing isolated test service');}const u=request({hostname:'127.0.0.1',port:target,path:q.url,method:q.method,headers:{...q.headers,'x-forwarded-proto':'https'}},v=>{r.writeHead(v.statusCode,v.headers);v.pipe(r)});u.on('error',()=>{r.writeHead(502);r.end()});q.pipe(u)});s.on('upgrade',(q,socket,head)=>{const u=request({hostname:'127.0.0.1',port:target,path:q.url,headers:q.headers});u.on('upgrade',(r,s,h)=>{socket.write('HTTP/1.1 101 Switching Protocols\\r\\n'+Object.entries(r.headers).map(([k,v])=>k+': '+v).join('\\r\\n')+'\\r\\n\\r\\n');if(h.length)socket.write(h);if(head.length)s.write(head);socket.pipe(s);s.pipe(socket)});u.on('error',()=>socket.destroy());u.end()});s.listen(port,'127.0.0.1')}\n`,
);
background("node", [proxyFile], "proxy");
async function tunnel(port, label) {
  background(
    "/tmp/cloudflared",
    ["tunnel", "--url", `http://127.0.0.1:${port}`, "--no-autoupdate", "--protocol", "http2"],
    label,
  );
  return until(
    () =>
      readFileSync(resolve(dir, label + ".log"), "utf8").match(
        /https:\/\/[a-z-]+\.trycloudflare\.com/,
      )?.[0],
  );
}
console.log("Starting dedicated public tunnels");
const ghostUrl = await tunnel(2369, "ghost-tunnel"),
  chatUrl = await tunnel(3301, "chat-tunnel");
console.log("Starting Ghost and MySQL");
command("docker", ["network", "create", "sextant-growth"]);
const mysqlEnv = file(
  "mysql.env",
  `MYSQL_ROOT_PASSWORD=${password}\nMYSQL_DATABASE=ghost\nMYSQL_USER=ghost\nMYSQL_PASSWORD=${password}\n`,
);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-mysql",
  "--network",
  "sextant-growth",
  "--network-alias",
  "mysql",
  "--env-file",
  mysqlEnv,
  "mysql:8.4",
  "--innodb-buffer-pool-size=134217728",
]);
await until(() => {
  command("docker", ["exec", "growth-mysql", "mysqladmin", "ping", "--silent"]);
  return true;
});
const ghostEnv = file(
  "ghost.env",
  `NODE_ENV=production\nurl=${ghostUrl}\nserver__host=0.0.0.0\ndatabase__client=mysql\ndatabase__connection__host=mysql\ndatabase__connection__user=ghost\ndatabase__connection__password=${password}\ndatabase__connection__database=ghost\nmail__transport=Direct\n`,
);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-ghost",
  "--network",
  "sextant-growth",
  "--env-file",
  ghostEnv,
  "-p",
  "127.0.0.1:2368:2368",
  "ghost:6.79.0-alpine",
]);
const admin = "http://127.0.0.1:2368/ghost/api/admin";
const gh = { "X-Forwarded-Proto": "https", Origin: ghostUrl };
await until(() => call(admin + "/authentication/setup/", "GET", undefined, gh));
await call(
  admin + "/authentication/setup/",
  "POST",
  {
    setup: [
      {
        name: "Sextant Acceptance Editor",
        email: "editor@example.test",
        password,
        blogTitle: "Sextant isolated acceptance",
      },
    ],
  },
  gh,
);
const session = await call(
  admin + "/session/",
  "POST",
  { username: "editor@example.test", password },
  gh,
);
gh.Cookie = session.headers.get("set-cookie").split(";")[0];
const integration = (
  await call(
    admin + "/integrations/?include=api_keys",
    "POST",
    { integrations: [{ name: "Sextant public acceptance" }] },
    gh,
  )
).data.integrations[0];
file("2369.ready", "ready");
console.log("Starting Chatwoot, PostgreSQL and Redis");
const pgEnv = file(
  "postgres.env",
  `POSTGRES_DB=chatwoot\nPOSTGRES_USER=postgres\nPOSTGRES_PASSWORD=${password}\n`,
);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-postgres",
  "--network",
  "sextant-growth",
  "--network-alias",
  "postgres",
  "--env-file",
  pgEnv,
  "pgvector/pgvector:pg16",
]);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-redis",
  "--network",
  "sextant-growth",
  "--network-alias",
  "redis",
  "redis:7-alpine",
]);
await until(() => {
  command("docker", ["exec", "growth-postgres", "pg_isready", "-U", "postgres"]);
  return true;
});
const chatEnv = file(
  "chat.env",
  `RAILS_ENV=production\nNODE_ENV=production\nINSTALLATION_ENV=docker\nFRONTEND_URL=${chatUrl}\nSECRET_KEY_BASE=${randomBytes(64).toString("hex")}\nPOSTGRES_HOST=postgres\nPOSTGRES_DATABASE=chatwoot\nPOSTGRES_USERNAME=postgres\nPOSTGRES_PASSWORD=${password}\nREDIS_URL=redis://redis:6379\nENABLE_ACCOUNT_SIGNUP=false\nMAILER_SENDER_EMAIL=acceptance@example.test\nSMTP_ADDRESS=127.0.0.1\nSMTP_PORT=1\nRAILS_LOG_TO_STDOUT=true\nRAILS_MAX_THREADS=3\nWEB_CONCURRENCY=1\nACTIVE_STORAGE_SERVICE=local\nACCEPT_PASSWORD=${password}\n`,
);
command("docker", [
  "run",
  "--rm",
  "--network",
  "sextant-growth",
  "--env-file",
  chatEnv,
  "chatwoot/chatwoot:v4.20.1",
  "bundle",
  "exec",
  "rails",
  "db:chatwoot_prepare",
]);
const seed = file(
  "seed.rb",
  `account=Account.create!(name:'Sextant isolated acceptance',locale:'en')\nuser=User.new(name:'Acceptance operator',email:'operator@example.test',password:ENV.fetch('ACCEPT_PASSWORD'));user.skip_confirmation!;user.save!\nAccountUser.create!(account:account,user:user,role: :administrator)\nchannel=Channel::WebWidget.create!(account:account,website_url:'http://localhost:3100',welcome_title:'Sextant acceptance support',welcome_tagline:'Dedicated synthetic test inbox',pre_chat_form_enabled:false,continuity_via_email:false)\ninbox=Inbox.create!(account:account,channel:channel,name:'Acceptance website',enable_auto_assignment:false);InboxMember.create!(inbox:inbox,user:user);user.notification_settings.update_all(email_flags:0)\nFile.write('/evidence/chat.json',{account_id:account.id,user_id:user.id,inbox_id:inbox.id,website_token:channel.website_token,access_token:user.access_token.token,version:'4.20.1'}.to_json)\n`,
);
command("docker", [
  "run",
  "--rm",
  "--network",
  "sextant-growth",
  "--env-file",
  chatEnv,
  "-v",
  dir + ":/evidence",
  "-v",
  seed + ":/seed.rb:ro",
  "chatwoot/chatwoot:v4.20.1",
  "bundle",
  "exec",
  "rails",
  "runner",
  "/seed.rb",
]);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-chat",
  "--network",
  "sextant-growth",
  "--env-file",
  chatEnv,
  "-p",
  "127.0.0.1:3300:3000",
  "chatwoot/chatwoot:v4.20.1",
  "bundle",
  "exec",
  "rails",
  "s",
  "-p",
  "3000",
  "-b",
  "0.0.0.0",
]);
command("docker", [
  "run",
  "-d",
  "--name",
  "growth-sidekiq",
  "--network",
  "sextant-growth",
  "--env-file",
  chatEnv,
  "chatwoot/chatwoot:v4.20.1",
  "bundle",
  "exec",
  "sidekiq",
  "-C",
  "config/sidekiq.yml",
]);
await until(async () => (await fetch("http://127.0.0.1:3300/auth/sign_in")).ok);
file("3301.ready", "ready");
const config = file(
  "trigger.json",
  JSON.stringify({
    name: "sextant-growth-accept-trigger",
    main: resolve("packages/content-trigger/src/index.ts"),
    compatibility_date: "2026-11-20",
    durable_objects: { bindings: [{ name: "REBUILD", class_name: "ContentRebuild" }] },
    migrations: [{ tag: "v1", new_sqlite_classes: ["ContentRebuild"] }],
    vars: {
      GITHUB_REPOSITORY: process.env.GITHUB_REPOSITORY,
      GITHUB_REF: "test/growth-hosted-acceptance",
    },
  }),
);
command("pnpm", ["--filter", "@sextant/saas", "exec", "wrangler", "deploy", "--config", config]);
const secrets = file(
  "trigger-secrets.json",
  JSON.stringify({
    GHOST_WEBHOOK_SECRET: process.env.GHOST_WEBHOOK_SECRET,
    GITHUB_ACTIONS_TOKEN: process.env.GH_TOKEN,
  }),
);
command("pnpm", [
  "--filter",
  "@sextant/saas",
  "exec",
  "wrangler",
  "secret",
  "bulk",
  secrets,
  "--config",
  config,
]);
const bundle = {
  ghost: { origin: ghostUrl, integration },
  chat: { ...JSON.parse(readFileSync(resolve(dir, "chat.json"), "utf8")), origin: chatUrl },
  trigger: "https://sextant-growth-accept-trigger.alluresocina.workers.dev",
};
const iv = randomBytes(12),
  cipher = createCipheriv("aes-256-gcm", createHash("sha256").update(password).digest(), iv),
  encrypted = Buffer.concat([cipher.update(JSON.stringify(bundle)), cipher.final()]);
file("access.enc", Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
console.log(
  JSON.stringify({
    ready: true,
    ghost: ghostUrl,
    chat: chatUrl,
    trigger: bundle.trigger,
    source: process.env.GITHUB_SHA,
  }),
);
