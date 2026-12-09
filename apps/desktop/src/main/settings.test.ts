import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SettingsStore } from "./settings";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function file(): string {
  const dir = mkdtempSync(join(tmpdir(), "bochica-settings-"));
  dirs.push(dir);
  return join(dir, "settings.json");
}

describe("strict privacy", () => {
  test("is off by default, also in files from before it existed", () => {
    const path = file();
    writeFileSync(path, JSON.stringify({ version: 1, mcpEnabled: {}, skillsDisabled: [] }));
    expect(new SettingsStore(path).strictPrivacy()).toBe(false);
    expect(new SettingsStore(file()).strictPrivacy()).toBe(false);
  });

  test("is saved", () => {
    const path = file();
    new SettingsStore(path).setStrictPrivacy(true);
    expect(new SettingsStore(path).strictPrivacy()).toBe(true);
  });
});
