// Run once on your own computer: node scripts/make-signing-key.mjs
// Creates the key that signs LabVault and stores it in this repo's GitHub secrets.
// Needs Java (keytool) and the GitHub CLI, signed in with: gh auth login
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const repo = "atreyakamat/fridge-inv";
const dir = join(homedir(), "labvault-signing"); // outside the repo, which is public
const keyFile = join(dir, "labvault.jks");
const passwordFile = join(dir, "password.txt");

const run = (cmd, args, options = {}) => {
  try {
    return execFileSync(cmd, args, { stdio: ["pipe", "pipe", "inherit"], ...options });
  } catch (e) {
    console.error(
      e.code === "ENOENT"
        ? `"${cmd}" was not found. Install ${cmd === "gh" ? "the GitHub CLI (cli.github.com)" : "a Java JDK (adoptium.net)"}, open a new terminal and run this again.`
        : `"${cmd}" failed. See the message above.`,
    );
    process.exit(1);
  }
};

run("gh", ["auth", "status"]);
mkdirSync(dir, { recursive: true });

if (!existsSync(keyFile)) {
  const password = existsSync(passwordFile) ? readFileSync(passwordFile, "utf8").trim() : randomBytes(24).toString("base64url");
  writeFileSync(passwordFile, password, { mode: 0o600 });
  run("keytool", [
    "-genkeypair", "-keystore", keyFile, "-storetype", "PKCS12", "-alias", "labvault",
    "-keyalg", "RSA", "-keysize", "3072", "-validity", "10000",
    "-storepass:env", "LABVAULT_PASS", "-keypass:env", "LABVAULT_PASS", "-dname", "CN=LabVault",
  ], { env: { ...process.env, LABVAULT_PASS: password } });
}

// Values go in through stdin so they never show up in the terminal or process list.
const setSecret = (name, value) => run("gh", ["secret", "set", name, "--repo", repo], { input: value });
setSecret("ANDROID_KEYSTORE_BASE64", readFileSync(keyFile).toString("base64"));
setSecret("ANDROID_KEYSTORE_PASSWORD", readFileSync(passwordFile, "utf8").trim());
run("gh", ["workflow", "run", "android-apk.yml", "--repo", repo]);

console.log(`Done. A signed build has started: https://github.com/${repo}/actions
Back up this folder somewhere safe. Without it, updates cannot install over the app:
  ${dir}`);
