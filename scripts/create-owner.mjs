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

console.log(`\nCreating the OWNER account on ${new URL(url).host}\n`);
const email = (process.env.OWNER_EMAIL ?? (await ask("Email: "))).toLowerCase();
const fullName = process.env.OWNER_NAME ?? (await ask("Full name: "));
const phoneRaw = process.env.OWNER_PHONE ?? (await ask("WhatsApp/phone number (optional, e.g. +919812345678): "));
const password = process.env.OWNER_PASSWORD ?? (await ask("Password (hidden): ", { hidden: true }));
const confirm = process.env.OWNER_PASSWORD ?? (await ask("Confirm password (hidden): ", { hidden: true }));

const problems = [];
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push("email looks invalid");
if (fullName.length < 1 || fullName.length > 120) problems.push("enter your full name");
const phone = phoneRaw ? phoneRaw.replace(/[\s-]/g, "") : null;
if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) problems.push("phone must look like +919812345678");
if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password))
  problems.push("password needs 12+ characters with upper- and lower-case letters and a number");
if (password !== confirm) problems.push("passwords don't match");
if (problems.length) { console.error("✘ " + problems.join("\n✘ ")); process.exit(1); }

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
