(async function boot() {
  const rootDocument = await fetch("/").then((response) => response.text());
  let scriptPath = rootDocument.match(/<script[^>]+src="([^"]+)"/i)?.[1];
  const stylesheets = [...rootDocument.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/gi)].map((match) => match[1]);
  const moduleEntry = [...document.querySelectorAll('script[type="module"]')]
    .some((script) => !script.src.endsWith("/route-bootstrap.js"));

  if (moduleEntry) {
    await new Promise((resolve) => {
      const root = document.getElementById("root");
      if (root?.childElementCount) return resolve();
      let timeout;
      const observer = new MutationObserver(() => {
        if (root?.childElementCount) {
          observer.disconnect();
          clearTimeout(timeout);
          resolve();
        }
      });
      observer.observe(root || document.body, { childList: true, subtree: true });
      timeout = setTimeout(() => {
        observer.disconnect();
        resolve();
      }, 1500);
    });
    if (document.getElementById("root")?.childElementCount) return;
  }

  if (!scriptPath || scriptPath.endsWith("/route-bootstrap.js")) {
    scriptPath = "/src/main.jsx";
  }

  for (const href of stylesheets) {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = href;
    document.head.append(stylesheet);
  }

  const script = document.createElement("script");
  script.src = scriptPath;
  if (scriptPath.endsWith(".jsx")) script.type = "module";
  document.head.append(script);
})();
