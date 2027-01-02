const SITE_URL = "https://studio-people-jp.github.io/";

function countMatches(text, pattern) {
  return (text.match(pattern) || []).length;
}

function cleanText(value) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method !== "GET") {
      return json({ ok: false, error: "method_not_allowed" }, 405);
    }

    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "studio-people-intelligence",
        mode: "read-only-site-inspection",
        timestamp: new Date().toISOString()
      });
    }

    if (url.pathname === "/inspect") {
      try {
        const response = await fetch(SITE_URL, {
          method: "GET",
          redirect: "follow",
          headers: { "Accept": "text/html" },
          signal: AbortSignal.timeout(10000)
        });

        const contentType = response.headers.get("content-type") || "";
        if (!response.ok) {
          return json({
            ok: false,
            target: SITE_URL,
            httpStatus: response.status,
            error: "upstream_request_failed"
          }, 502);
        }

        if (!contentType.includes("text/html")) {
          return json({
            ok: false,
            target: SITE_URL,
            contentType,
            error: "unexpected_content_type"
          }, 502);
        }

        const html = await response.text();
        const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const descriptionMatch = html.match(
          /<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i
        ) || html.match(
          /<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i
        );
        const languageMatch = html.match(/<html\b[^>]*lang=["']([^"']+)["']/i);
        const finalUrl = response.url || SITE_URL;

        return json({
          ok: true,
          service: "studio-people-intelligence",
          mode: "read-only-site-inspection",
          inspectedAt: new Date().toISOString(),
          site: {
            requestedUrl: SITE_URL,
            finalUrl,
            httpStatus: response.status,
            contentType,
            language: languageMatch ? languageMatch[1] : null,
            title: titleMatch ? cleanText(titleMatch[1]) : null,
            description: descriptionMatch ? cleanText(descriptionMatch[1]) : null,
            htmlBytes: new TextEncoder().encode(html).length,
            counts: {
              headings: countMatches(html, /<h[1-6]\b/gi),
              links: countMatches(html, /<a\b/gi),
              images: countMatches(html, /<img\b/gi),
              forms: countMatches(html, /<form\b/gi),
              scripts: countMatches(html, /<script\b/gi),
              stylesheets: countMatches(html, /<link\b[^>]*rel=["']stylesheet["']/gi)
            }
          },
          safety: {
            repositoryRead: false,
            repositoryWrite: false,
            siteWrite: false,
            aiAnalysis: false,
            note: "Only the public homepage HTML was fetched. No site or repository files were changed."
          }
        });
      } catch (error) {
        return json({
          ok: false,
          target: SITE_URL,
          error: "site_fetch_failed",
          detail: error instanceof Error ? error.message : "Unknown error"
        }, 502);
      }
    }

    return json({
      service: "studio-people-intelligence",
      status: "running",
      endpoints: ["/health", "/inspect"],
      message: "Read-only homepage inspection is available at /inspect."
    });
  }
};
