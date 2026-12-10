import { expect, test, vi } from "vitest";
import { createGitHubRestClient } from "../../src/github-api/rest-client.js";

test("binds requests to an enterprise API root and encodes query parameters", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
  const client = createGitHubRestClient({
    root: "https://github.example/api/v3/",
    repository: "owner/repo",
    token: "test",
    request,
  });
  await client.get("actions/runs", { branch: "feature/a" });
  expect(String(request.mock.calls[0]?.[0])).toBe(
    "https://github.example/api/v3/repos/owner/repo/actions/runs?branch=feature%2Fa",
  );
  expect(request.mock.calls[0]?.[1]).toMatchObject({
    redirect: "error",
    headers: { Authorization: "Bearer test" },
  });
  await client.post("actions/workflows/test.yml/dispatches", { ref: "main" });
  expect(request.mock.calls[1]?.[1]).toMatchObject({
    method: "POST",
    body: '{"ref":"main"}',
  });
  expect(() => client.get("../other")).toThrow("Invalid GitHub API path");
});
