const { test, expect } = require("@playwright/test");

test("homepage exposes both structures and protected routes send visitors to login", async ({ page }) => {
  await page.goto("/design-preview");
  await expect(page.getByRole("heading", { name: /studio-led/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /community-led/i })).toBeVisible();
  await expect(page.getByText("Tools and technologies in your toolkit.", { exact: true })).toBeVisible();
  for (const tool of [
    "Pytest", "Jest", "Node test runner", "k6 load testing", "static typing", "Git & GitHub",
    "React", "Vite", "React Router", "Bootstrap", "Axios",
  ]) {
    await expect(page.getByText(tool, { exact: false }).first()).toBeVisible();
  }
  await expect(page.getByText(
    "Built a MERN app with explore, likes, comments, follows, and profiles, behind a protected-route React client.",
    { exact: true },
  )).toBeVisible();
  await expect(page.getByText(
    "Hardened the REST API with JWT auth, bcrypt hashing, Helmet, CORS allow-listing, rate limiting, and health/readiness probes.",
    { exact: true },
  )).toBeVisible();
  await expect(page.getByText(
    "Verified with backend and frontend test suites plus a k6 load test on the posts endpoints.",
    { exact: true },
  )).toBeVisible();

  await page.goto("/community");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /welcome back|sign in/i })).toBeVisible();
});

test("members can post, comment, like, follow, and edit their profile", async ({ page }) => {
  const tag = `${Date.now()}`;
  const owner = `member${tag.slice(-7)}`;
  const reader = `reader${tag.slice(-7)}`;
  const ownerEmail = `${owner}@example.test`;
  const readerEmail = `${reader}@example.test`;
  const ownerMobile = `+1415555${String(Date.now()).slice(-4)}`;
  const readerMobile = `+1415666${String(Date.now()).slice(-4)}`;
  const password = "LocalCommunityPass9";
  const postText = `A real community post ${tag}`;
  const commentText = `Helpful thought ${tag}`;

  async function signUp(username, email, mobile) {
    await page.goto("/signup");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Mobile number").fill(mobile);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /create account/i }).click();
  }

  await signUp(owner, ownerEmail, ownerMobile);
  await expect(page).toHaveURL(/\/community/);
  await page.getByLabel(/share a thought|write a post/i).fill(postText);
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  const post = page.getByText(postText, { exact: true });
  await expect(post).toBeVisible();

  await page.getByRole("button", { name: /sign out/i }).click();
  await signUp(reader, readerEmail, readerMobile);
  await expect(page).toHaveURL(/\/community/);
  await expect(page.getByText(postText, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /like post/i }).first().click();
  await expect(page.getByRole("button", { name: /unlike post/i }).first()).toBeVisible();
  await page.getByLabel(/write a comment/i).first().fill(commentText);
  await page.getByRole("button", { name: /send comment|comment/i }).last().click();
  await expect(page.getByText(commentText, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`follow ${owner}`, "i") }).click();
  await expect(page.getByRole("button", { name: new RegExp(`following ${owner}`, "i") })).toBeVisible();

  await page.getByRole("link", { name: new RegExp(reader, "i") }).click();
  await page.getByRole("button", { name: /edit profile/i }).click();
  await page.getByLabel(/display name/i).fill("Community Reader");
  await page.getByLabel(/^bio$/i).fill("Sharing what I learn.");
  await page.getByRole("button", { name: /save profile/i }).click();
  await expect(page.getByRole("heading", { name: "Community Reader" })).toBeVisible();
});

test("community reports when follow status cannot be refreshed", async ({ page }) => {
  const tag = `${Date.now()}`;
  const owner = `owner${tag.slice(-7)}`;
  const reader = `reader${tag.slice(-7)}`;
  const password = "LocalCommunityPass9";

  async function signUp(username) {
    await page.goto("/signup");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Email address").fill(`${username}@example.test`);
    await page.getByLabel("Mobile number").fill(`+141555${String(Date.now()).slice(-5)}`);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /create account/i }).click();
  }

  await signUp(owner);
  await page.getByLabel(/share a thought|write a post/i).fill(`Post ${tag}`);
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(page.getByText(`Post ${tag}`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /sign out/i }).click();

  await page.route("**/api/community/users/**", (route) => route.abort());
  await signUp(reader);
  await expect(page.getByRole("alert")).toContainText("follow status could not be refreshed");
  await expect(page.getByText(`Post ${tag}`, { exact: true })).toBeVisible();
});

test("protected routes report when the session check is unavailable", async ({ page }) => {
  await page.route("**/api/me", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ error: "Session service unavailable." }),
  }));
  await page.goto("/community");
  await expect(page.getByRole("alert")).toContainText("Could not verify your session");
  await expect(page.getByRole("button", { name: /retry session check/i })).toBeVisible();
});

test("members remain on the community page when logout is not confirmed", async ({ page }) => {
  const username = `logout${String(Date.now()).slice(-7)}`;
  await page.route("**/api/auth/logout", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ error: "Logout service unavailable." }),
  }));
  await page.goto("/signup");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email address").fill(`${username}@example.test`);
  await page.getByLabel("Mobile number").fill(`+141577${String(Date.now()).slice(-5)}`);
  await page.getByLabel("Password").fill("LocalCommunityPass9");
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/community/);
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page.getByRole("alert")).toContainText("Could not sign out");
  await expect(page).toHaveURL(/\/community/);
  await expect(page.getByRole("link", { name: new RegExp(username, "i") })).toBeVisible();
});
