#!/usr/bin/env node
/**
 * One-time setup: creates the OWNER admin account.
 *
 *   npm run admin:create-owner
 *
 * Runs on YOUR machine with the secret key from .env.local. It asks for your details in the
 * terminal (the password is typed hidden and never printed or logged). Refuses to run if an
 * owner already exists. Staff accounts are added later from the admin panel by the owner.
 */
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret?.startsWith("sb_secret_")) {
  console.error("✘ NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");
  process.exit(1);
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Hide typed characters: print the prompt once, then swallow echoed input.
      rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(question); };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { count, error: countError } = await supabase.from("staff").select("id", { count: "exact", head: true }).eq("role", "owner");
if (countError) { console.error("✘ Could not reach the database:", countError.message); process.exit(1); }
if (count > 0) { console.error("✘ An owner account already exists. Nothing to do."); process.exit(1); }

/** Ask until `validate` returns no problem (or fail after 5 tries / in non-interactive mode). */
async function askValid(envValue, question, validate, opts) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const value = envValue ?? (await ask(question, opts));
    const problem = validate(value);
    if (!problem) return value;
    console.error(`  ✘ ${problem}`);
    if (envValue !== undefined) process.exit(1);
  }
  console.error("✘ Too many attempts."); process.exit(1);
}

// Pasting into a terminal can wrap text in invisible "bracketed paste" markers — remove them.
const clean = (v) => v.replace(/\x1b\[20[01]~/g, "");

function passwordProblem(pw) {
  const missing = [];
  if (pw.length < 12) missing.push(`at least 12 characters (yours has ${pw.length})`);
  if (!/[a-z]/.test(pw)) missing.push("a lowercase letter");
  if (!/[A-Z]/.test(pw)) missing.push("an UPPERCASE letter");
  if (!/\d/.test(pw)) missing.push("a number");
  return missing.length ? `Password needs ${missing.join(", ")}. Example: Saar-Admin-2026` : null;
}

console.log(`\nCreating the OWNER account on ${new URL(url).host}\n`);
const email = (await askValid(process.env.OWNER_EMAIL, "Email: ",
  (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : "That email looks invalid."))).toLowerCase();
const fullName = await askValid(process.env.OWNER_NAME, "Full name: ",
  (v) => (v.length >= 1 && v.length <= 120 ? null : "Enter your full name."));
const phoneRaw = await askValid(process.env.OWNER_PHONE, "WhatsApp/phone number (optional, e.g. +919812345678, Enter to skip): ",
  (v) => (!v || /^\+[1-9]\d{7,14}$/.test(v.replace(/[\s-]/g, "")) ? null : "Phone must look like +919812345678 (with country code)."));
const phone = phoneRaw ? phoneRaw.replace(/[\s-]/g, "") : null;

console.log("\nPassword rules: 12+ characters, with a lowercase letter, an UPPERCASE letter and a number.");
let password;
for (;;) {
  password = clean(await askValid(process.env.OWNER_PASSWORD, "Password (hidden — nothing shows while typing): ", (v) => passwordProblem(clean(v)), { hidden: true }));
  const confirm = clean(process.env.OWNER_PASSWORD ?? (await ask("Confirm password (hidden): ", { hidden: true })));
  if (password === confirm) break;
  console.error("  ✘ The two passwords don't match. Let's try again.");
  if (process.env.OWNER_PASSWORD) process.exit(1);
}

const { data: created, error: userError } = await supabase.auth.admin.createUser({
  email, password, email_confirm: true, user_metadata: { full_name: fullName },
});
if (userError) { console.error("✘ Could not create the login:", userError.message); process.exit(1); }

const { error: staffError } = await supabase.from("staff").insert({
  auth_user_id: created.user.id, full_name: fullName, email, phone_e164: phone,
  role: "owner", must_change_password: false,
});
if (staffError) {
  await supabase.auth.admin.deleteUser(created.user.id); // roll back so you can simply retry
  console.error("✘ Could not create the owner profile:", staffError.message);
  process.exit(1);
}

console.log(`\n✓ Owner account created for ${email}. Sign in at /admin/login`);
