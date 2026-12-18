const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { apiRequest, createAccount, startRealApp, stopRealApp } = require("./helpers/real-app");

let app;

before(async () => {
  app = await startRealApp();
});

after(async () => {
  if (app) await stopRealApp(app.child);
});

test("community supports protected posting, follows, likes, comments, and profiles", async () => {
  const author = await createAccount(app.url, {
    username: "authorone",
    email: "authorone@example.test",
    mobile: "+14155550111",
    password: "author-password-9",
  });
  const reader = await createAccount(app.url, {
    username: "readertwo",
    email: "readertwo@example.test",
    mobile: "+14155550222",
    password: "reader-password-9",
  });

  const unauthenticated = await fetch(`${app.url}/api/community/feed`);
  assert.equal(unauthenticated.status, 401);

  const invalidPost = await apiRequest(app.url, author.cookie, "/api/community/posts", {
    method: "POST",
    body: { content: "   " },
  });
  assert.equal(invalidPost.response.status, 400);

  const createdPost = await apiRequest(app.url, author.cookie, "/api/community/posts", {
    method: "POST",
    body: { content: "  A practical interview lesson  " },
  });
  assert.equal(createdPost.response.status, 201);
  assert.equal(createdPost.data.post.content, "A practical interview lesson");
  const postId = createdPost.data.post.id;

  const explore = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=explore");
  assert.equal(explore.response.status, 200);
  assert.equal(explore.data.posts.some((post) => post.id === postId), true);
  assert.equal(JSON.stringify(explore.data).includes(author.user.email), false);

  const followingBefore = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=following");
  assert.equal(followingBefore.data.posts.some((post) => post.id === postId), false);

  const followed = await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}/follow`,
    { method: "PUT" },
  );
  assert.equal(followed.response.status, 200);
  await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}/follow`,
    { method: "PUT" },
  );
  const authorProfile = await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}`,
  );
  assert.equal(authorProfile.data.profile.followersCount, 1);
  const selfFollow = await apiRequest(
    app.url,
    author.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}/follow`,
    { method: "PUT" },
  );
  assert.equal(selfFollow.response.status, 400);
  const followingAfter = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=following");
  assert.equal(followingAfter.data.posts.some((post) => post.id === postId), true);
  const unfollowed = await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}/follow`,
    { method: "DELETE" },
  );
  assert.equal(unfollowed.response.status, 200);
  const followingAfterUnfollow = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=following");
  assert.equal(followingAfterUnfollow.data.posts.some((post) => post.id === postId), false);
  await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}/follow`,
    { method: "PUT" },
  );

  const liked = await apiRequest(app.url, reader.cookie, `/api/community/posts/${postId}/like`, {
    method: "PUT",
  });
  assert.equal(liked.response.status, 200);
  await apiRequest(app.url, reader.cookie, `/api/community/posts/${postId}/like`, {
    method: "PUT",
  });
  const likedFeed = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=following");
  const likedPost = likedFeed.data.posts.find((post) => post.id === postId);
  assert.equal(likedPost.likedByViewer, true);
  assert.equal(likedPost.likesCount, 1);
  const unlike = await apiRequest(app.url, reader.cookie, `/api/community/posts/${postId}/like`, {
    method: "DELETE",
  });
  assert.equal(unlike.response.status, 200);
  const unlikedFeed = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=following");
  const unlikedPost = unlikedFeed.data.posts.find((post) => post.id === postId);
  assert.equal(unlikedPost.likedByViewer, false);
  assert.equal(unlikedPost.likesCount, 0);

  const comment = await apiRequest(app.url, reader.cookie, `/api/community/posts/${postId}/comments`, {
    method: "POST",
    body: { content: "This helped me prepare." },
  });
  assert.equal(comment.response.status, 201);
  assert.equal(comment.data.comment.content, "This helped me prepare.");
  const forbiddenCommentDelete = await apiRequest(
    app.url,
    author.cookie,
    `/api/community/comments/${comment.data.comment.id}`,
    { method: "DELETE" },
  );
  assert.equal(forbiddenCommentDelete.response.status, 403);
  const commentDelete = await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/comments/${comment.data.comment.id}`,
    { method: "DELETE" },
  );
  assert.equal(commentDelete.response.status, 204);
  const commentsAfterDelete = await apiRequest(
    app.url,
    author.cookie,
    `/api/community/posts/${postId}/comments`,
  );
  assert.equal(commentsAfterDelete.data.comments.some((item) => item.id === comment.data.comment.id), false);

  const profileUpdate = await apiRequest(app.url, author.cookie, "/api/community/me/profile", {
    method: "PUT",
    body: { displayName: "Interview Mentor", bio: "Sharing practical interview lessons." },
  });
  assert.equal(profileUpdate.response.status, 200);
  assert.equal(profileUpdate.data.profile.displayName, "Interview Mentor");

  const publicProfile = await apiRequest(
    app.url,
    reader.cookie,
    `/api/community/users/${encodeURIComponent(author.user.username)}`,
  );
  assert.equal(publicProfile.response.status, 200);
  assert.equal(publicProfile.data.profile.bio, "Sharing practical interview lessons.");
  assert.equal("email" in publicProfile.data.profile, false);
  assert.equal("mobile" in publicProfile.data.profile, false);

  const forbiddenPostDelete = await apiRequest(app.url, reader.cookie, `/api/community/posts/${postId}`, {
    method: "DELETE",
  });
  assert.equal(forbiddenPostDelete.response.status, 403);
  const postDelete = await apiRequest(app.url, author.cookie, `/api/community/posts/${postId}`, {
    method: "DELETE",
  });
  assert.equal(postDelete.response.status, 204);
  const exploreAfterDelete = await apiRequest(app.url, reader.cookie, "/api/community/feed?scope=explore");
  assert.equal(exploreAfterDelete.data.posts.some((post) => post.id === postId), false);
});
