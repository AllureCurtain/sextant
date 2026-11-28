import { expect, it } from "vitest";
import { licenseFailures } from "./license-policy.mjs";
const approved = [
  {
    name: "compiler",
    version: "1.2.3",
    license: "MPL-2.0",
    notice: "docs/licenses/compiler.txt",
    reason: "Existing build dependency",
  },
];
it("requires an exact version and license rather than a package wildcard", () => {
  expect(
    licenseFailures({ "MPL-2.0": [{ name: "compiler", versions: ["1.2.3"] }] }, approved),
  ).toEqual([]);
  expect(
    licenseFailures({ "MPL-2.0": [{ name: "compiler", versions: ["1.2.4"] }] }, approved),
  ).toEqual(["compiler@1.2.4: MPL-2.0"]);
  expect(
    licenseFailures({ Unknown: [{ name: "compiler", versions: ["1.2.3"] }] }, approved),
  ).toEqual(["compiler@1.2.3: Unknown"]);
  expect(
    licenseFailures({ "MIT AND Unknown": [{ name: "new-package", versions: ["1"] }] }, approved),
  ).toHaveLength(1);
});
it("accepts allowed declarations and rejects duplicate approvals", () => {
  expect(
    licenseFailures(
      {
        "MIT OR Apache-2.0": [{ name: "sdk", versions: ["1"] }],
        ISC: [{ name: "xml", versions: ["1"] }],
      },
      [],
    ),
  ).toEqual([]);
  expect(() => licenseFailures({}, [...approved, ...approved])).toThrow(
    "Invalid license exception",
  );
});
