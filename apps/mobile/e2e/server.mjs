// Plays the other device during the test on the emulator, against a local Supabase.
//   node server.mjs user                 makes an account and prints it for the shell
//   node server.mjs expect <words>       waits until the phone's memory is on the server
//   node server.mjs expect-file          waits until a photograph is on the server
//   node server.mjs add <title>          adds a memory, as the website would
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const status = JSON.parse(
  execSync("pnpm exec supabase status -o json", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).replace(/^[^{]*/, ""),
);
const url = status.API_URL;
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`Refusing ${url}`);
const publishable = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
const secret = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;

async function call(path, { key = publishable, token = key, ...options } = {}) {
  const response = await fetch(url + path, {
    ...options,
    headers: {
      apikey: key,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...options.headers,
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${path}: ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Signed in like a real app, so that the same rules apply. */
async function signIn() {
  const { TEST_EMAIL: email, TEST_PASSWORD: password } = process.env;
  const session = await call("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return { token: session.access_token, id: session.user.id };
}

async function waitFor(what, check) {
  for (let attempt = 0; attempt < 45; attempt++) {
    if (await check()) return console.log(`On the server: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Never arrived on the server: ${what}`);
}

const [command, words] = process.argv.slice(2);
if (command === "user") {
  const email = `${randomUUID().slice(0, 8)}@lifeline.test`;
  const password = randomUUID();
  await call("/auth/v1/admin/users", {
    key: secret,
    method: "POST",
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  console.log(
    `TEST_EMAIL=${email}\nTEST_PASSWORD=${password}\nTEST_KEY=${publishable}\nTEST_URL=http://10.0.2.2:54321`,
  );
} else {
  const { token, id } = await signIn();
  const memories = () => call("/rest/v1/memories?select=*&deleted_at=is.null", { token });
  if (command === "expect") {
    await waitFor(words, async () => {
      const found = (await memories()).filter(
        ({ title, description }) => title === words || description === words,
      );
      if (found.length > 1) throw new Error(`Saved ${found.length} times: ${words}`);
      return found.length === 1;
    });
  } else if (command === "expect-file") {
    await waitFor("a photograph", async () => {
      const [file] = await call("/rest/v1/attachments?select=*", { token });
      if (!file) return false;
      const response = await fetch(
        `${url}/storage/v1/object/authenticated/attachments/${file.file_path}`,
        { headers: { apikey: publishable, authorization: `Bearer ${token}` } },
      );
      const { byteLength } = await response.arrayBuffer();
      return response.ok && byteLength === file.file_size;
    });
  } else if (command === "add") {
    await call("/rest/v1/memories", {
      token,
      method: "POST",
      body: JSON.stringify({
        id: randomUUID(),
        user_id: id,
        title: words,
        memory_type: "event",
        start_date: new Date().toISOString().slice(0, 10),
      }),
    });
  } else throw new Error(`Unknown command: ${command}`);
}
