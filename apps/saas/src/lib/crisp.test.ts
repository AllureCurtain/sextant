import { expect, test } from "vitest";
import { chatEnabled, installCrisp, type CrispWindow } from "./crisp";

test("chat defaults to production and requires an explicit development opt-in", () => {
  expect(chatEnabled(true, undefined)).toBe(true);
  for (const value of [undefined, "", "false", true]) expect(chatEnabled(false, value)).toBe(false);
  expect(chatEnabled(false, "true")).toBe(true);
});

test("remounts keep one document widget and failed loads permit a later retry", () => {
  const scripts: { src: string; onerror?: () => void }[] = [];
  const document = {
    querySelector: () => scripts[0],
    createElement: () => {
      const script = {
        src: "",
        dataset: {},
        async: false,
        remove: () => scripts.splice(scripts.indexOf(script), 1),
      };
      return script;
    },
    head: { appendChild: (script: (typeof scripts)[number]) => scripts.push(script) },
  } as unknown as Document;
  const target: CrispWindow = {};
  const id = "00000000-0000-4000-8000-000000000001";
  installCrisp("bad-id", target, document);
  expect(scripts).toHaveLength(0);
  installCrisp(id, target, document);
  target.$crisp!.push(["fixture"]);
  installCrisp(id, target, document);
  expect(scripts).toHaveLength(1);
  expect(target.$crisp).toEqual([["fixture"]]);
  scripts[0]!.onerror!();
  expect(scripts).toHaveLength(0);
  installCrisp(id, target, document);
  expect(scripts).toHaveLength(1);
});
