const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const workflow = readFileSync(
  join(__dirname, "../.github/workflows/build-android-apk.yml"),
  "utf8"
);

test("production APK publishing is restricted to main", () => {
  const publishLine = workflow.indexOf("- name: Publish APK and update metadata to Supabase Storage");
  assert.notEqual(publishLine, -1, "production publish step must exist");

  const publishBlock = workflow.slice(publishLine, workflow.indexOf("\n      - name:", publishLine + 1));
  assert.match(publishBlock, /\n        if: github\.ref == 'refs\/heads\/main'\n/);
});

test("0.4.0 development branch triggers CI", () => {
  const triggerLine = workflow.split("\n").find(line => line.includes("branches: ["));
  assert.ok(triggerLine, "push branch filter must exist");
  assert.match(triggerLine, /feature\/major-update-0\.4\.0/);
});

test("feature builds still verify and upload APK artifacts", () => {
  const verifyBlock = workflow.slice(
    workflow.indexOf("- name: Verify APK signature"),
    workflow.indexOf("\n      - name:", workflow.indexOf("- name: Verify APK signature") + 1)
  );
  const uploadBlock = workflow.slice(workflow.indexOf("- name: Upload APK"));
  assert.match(verifyBlock, /["]\\$APKSIGNER["]\\s+verify/);
  assert.match(uploadBlock, /actions\/upload-artifact@v4/);
  assert.doesNotMatch(uploadBlock.split("\n").slice(0, 6).join("\n"), /\n\s+if:/);
});
