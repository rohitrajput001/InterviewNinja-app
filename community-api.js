const { randomUUID } = require("node:crypto");
const express = require("express");

function createCommunityRouter(store) {
  const router = express.Router();

  router.get("/feed", async (request, response) => {
    const scope = request.query.scope || "explore";
    if (scope !== "explore" && scope !== "following") {
      return response.status(400).json({ error: "Feed scope must be explore or following." });
    }
    const posts = await store.listCommunityPosts(request.user.id, scope, 50);
    return response.json({ posts });
  });

  router.post("/posts", async (request, response) => {
    const content = typeof request.body?.content === "string" ? request.body.content.trim() : "";
    if (!content || Array.from(content).length > 2000) {
      return response.status(400).json({ error: "Post content must be between 1 and 2000 characters." });
    }
    const post = await store.createCommunityPost(randomUUID(), request.user.id, content);
    if (!post) return response.status(404).json({ error: "User not found." });
    return response.status(201).json({ post });
  });

  router.delete("/posts/:id", async (request, response) => {
    const result = await store.deleteCommunityPost(request.params.id, request.user.id);
    if (result === "missing") return response.status(404).json({ error: "Post not found." });
    if (result === "forbidden") return response.status(403).json({ error: "Only the post author can delete it." });
    return response.status(204).end();
  });

  router.put("/posts/:id/like", async (request, response) => {
    const post = await store.findCommunityPost(request.params.id);
    if (!post) return response.status(404).json({ error: "Post not found." });
    await store.setCommunityLike(post.id, request.user.id, true);
    return response.json({ success: true });
  });

  router.delete("/posts/:id/like", async (request, response) => {
    const post = await store.findCommunityPost(request.params.id);
    if (!post) return response.status(404).json({ error: "Post not found." });
    await store.setCommunityLike(post.id, request.user.id, false);
    return response.json({ success: true });
  });

  router.get("/posts/:id/comments", async (request, response) => {
    const post = await store.findCommunityPost(request.params.id);
    if (!post) return response.status(404).json({ error: "Post not found." });
    return response.json({ comments: await store.listCommunityComments(post.id) });
  });

  router.post("/posts/:id/comments", async (request, response) => {
    const content = typeof request.body?.content === "string" ? request.body.content.trim() : "";
    if (!content || Array.from(content).length > 500) {
      return response.status(400).json({ error: "Comment content must be between 1 and 500 characters." });
    }
    const post = await store.findCommunityPost(request.params.id);
    if (!post) return response.status(404).json({ error: "Post not found." });
    const comment = await store.createCommunityComment(
      randomUUID(),
      post.id,
      request.user.id,
      content
    );
    if (!comment) return response.status(404).json({ error: "User not found." });
    return response.status(201).json({ comment });
  });

  router.delete("/comments/:id", async (request, response) => {
    const result = await store.deleteCommunityComment(request.params.id, request.user.id);
    if (result === "missing") return response.status(404).json({ error: "Comment not found." });
    if (result === "forbidden") return response.status(403).json({ error: "Only the comment author can delete it." });
    return response.status(204).end();
  });

  router.put("/users/:username/follow", async (request, response) => {
    const user = await store.findCommunityUserByUsername(request.params.username);
    if (!user) return response.status(404).json({ error: "User not found." });
    if (user.id === request.user.id) return response.status(400).json({ error: "You cannot follow yourself." });
    await store.setCommunityFollow(request.user.id, user.id, true);
    return response.json({ success: true });
  });

  router.delete("/users/:username/follow", async (request, response) => {
    const user = await store.findCommunityUserByUsername(request.params.username);
    if (!user) return response.status(404).json({ error: "User not found." });
    if (user.id === request.user.id) return response.status(400).json({ error: "You cannot follow yourself." });
    await store.setCommunityFollow(request.user.id, user.id, false);
    return response.json({ success: true });
  });

  router.get("/users/:username", async (request, response) => {
    const profile = await store.getCommunityProfileByUsername(request.params.username, request.user.id);
    if (!profile) return response.status(404).json({ error: "User not found." });
    return response.json({ profile });
  });

  router.put("/me/profile", async (request, response) => {
    const displayName = typeof request.body?.displayName === "string" ? request.body.displayName.trim() : null;
    const bio = typeof request.body?.bio === "string" ? request.body.bio.trim() : null;
    if (displayName === null || bio === null) {
      return response.status(400).json({ error: "Display name and bio must be strings." });
    }
    if (Array.from(displayName).length > 50 || Array.from(bio).length > 160) {
      return response.status(400).json({ error: "Display name must be at most 50 characters and bio at most 160." });
    }
    const profile = await store.updateCommunityProfile(request.user.id, displayName, bio);
    if (!profile) return response.status(404).json({ error: "User not found." });
    return response.json({ profile });
  });

  router.use((error, _request, response, _next) => {
    console.error("[community] Request failed.", error);
    if (response.headersSent) return;
    return response.status(503).json({ error: "Community service is temporarily unavailable." });
  });

  return router;
}

module.exports = { createCommunityRouter };
