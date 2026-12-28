import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { politeFetch, serverFetch } from "./fetch";

const answers = (...statuses: (number | "cut off")[]) => {
  const fake = vi.fn(async () => {
    const status = statuses.length > 1 ? statuses.shift()! : statuses[0];
    if (status === "cut off") throw new TypeError("fetch failed");
    return new Response(null, { status });
  });
  vi.stubGlobal("fetch", fake);
  return fake;
};
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const DESK = "https://db.example/rest/v1/rpc/my_desk";
const RENEW = "https://db.example/auth/v1/token?grant_type=refresh_token";
const ENTER = "https://db.example/auth/v1/token?grant_type=password";
const settle = async (asked: Promise<Response>) => {
  const answer = asked.then(
    (a) => a.status,
    (e: Error) => e.message,
  );
  await vi.runAllTimersAsync();
  return answer;
};

test("a crowd at the sign-in service is a reason to wait, not the end of a session", async () => {
  answers(429);
  expect(await settle(politeFetch(RENEW))).toBe(503); // the library tries again after a 503, and forgets the session after a 429
  expect(await settle(politeFetch(ENTER))).toBe(429); // the sign-in page puts this one in words
  answers(400);
  expect(await settle(politeFetch(RENEW))).toBe(400); // a session that has truly ended
});

test("the server reads again when the database stumbles, and gives up after three times", async () => {
  let asked = answers(503, "cut off", 200);
  expect(await settle(serverFetch(DESK))).toBe(200);
  expect(asked).toHaveBeenCalledTimes(3);
  asked = answers(504);
  expect(await settle(serverFetch(DESK))).toBe(504);
  expect(asked).toHaveBeenCalledTimes(3);
  answers("cut off");
  expect(await settle(serverFetch(DESK))).toBe("fetch failed");
});

test("a refusal is an answer, and the sign-in service is asked once, because its library tries again by itself", async () => {
  const refused = answers(403);
  expect(await settle(serverFetch(DESK))).toBe(403);
  expect(refused).toHaveBeenCalledTimes(1);
  const busy = answers(429);
  expect(await settle(serverFetch(RENEW))).toBe(503);
  expect(busy).toHaveBeenCalledTimes(1);
});
