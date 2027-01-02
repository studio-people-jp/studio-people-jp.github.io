const SITE_URL = "https://studio-people-jp.github.io/";
const MAX_ITEMS = 30;

function countMatches(value, pattern) {
  return (value.match(pattern) || []).length;
}

function decodeEntities(value) {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
}

function cleanText(value, limit = 240) {
  return decodeEntities(value.replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, limit);
}

function getAttr(tag, name) {
  const match = tag.match(new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return match ? decodeEntities(match[1] ?? match[2] ?? match[3] ?? "") : null;
}

function collect(html, regex, mapper) {
  const items = [];
  let match;
  while ((match = regex.exec(html)) !== null && items.length < MAX_ITEMS) items.push(mapper(match));
  return items;
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

function buildImprovementReport(html, inspectedAt) {
  const descriptionMatch = html.match(/<meta\\b(?=[^>]*\\bname\\s*=\\s*["']description["'])[^>]*>/i);
  const description = descriptionMatch ? getAttr(descriptionMatch[0], "content") : null;
  const headings = collect(html, /<h([1-6])\\b[^>]*>([\\s\\S]*?)<\\/h\\1\\s*>/gi, match => ({ level: Number(match[1]), text: cleanText(match[2], 180) }));
  const images = collect(html, /<img\\b[^>]*>/gi, match => ({ hasAlt: getAttr(match[0], "alt") !== null }));
  const links = collect(html, /<a\\b[^>]*>([\\s\\S]*?)<\\/a\\s*>/gi, match => ({
    hasAccessibleName: Boolean(cleanText(match[1]) || getAttr(match[0], "aria-label") || getAttr(match[0], "title"))
  }));
  const h1Count = headings.filter(item => item.level === 1).length;
  const missingAltCount = images.filter(item => !item.hasAlt).length;
  const unnamedLinkCount = links.filter(item => !item.hasAccessibleName).length;
  const findings = [];

  if (!description) findings.push({
    id: "SEO-001",
    priority: "P2",
    category: "SEO",
    title: "Meta description is missing",
    evidence: "No meta name=description tag was found in the homepage HTML.",
    recommendation: "Add a concise, page-specific description that accurately summarizes the site. Review the wording before publishing."
  });
  if (h1Count === 0) findings.push({
    id: "SEM-001",
    priority: "P2",
    category: "Structure",
    title: "No H1 heading found",
    evidence: "The homepage contains zero H1 elements.",
    recommendation: "Add one clear primary heading that describes the homepage."
  });
  if (h1Count > 1) findings.push({
    id: "SEM-002",
    priority: "P3",
    category: "Structure",
    title: "Multiple H1 headings found",
    evidence: `The homepage contains ${h1Count} H1 elements.`,
    recommendation: "Review the heading hierarchy and use a single primary page heading where appropriate."
  });
  if (missingAltCount > 0) findings.push({
    id: "A11Y-001",
    priority: "P2",
    category: "Accessibility",
    title: "Images without an alt attribute",
    evidence: `${missingAltCount} of ${images.length} images have no alt attribute.`,
    recommendation: "Add meaningful alternative text to informative images; use an empty alt value for decorative images."
  });
  if (unnamedLinkCount > 0) findings.push({
    id: "A11Y-002",
    priority: "P2",
    category: "Accessibility",
    title: "Links without an accessible name",
    evidence: `${unnamedLinkCount} of ${links.length} links have no detectable text, aria-label, or title.`,
    recommendation: "Give each link a concise accessible name, including image-only links."
  });

  const priorityOrder = { P1: 1, P2: 2, P3: 3 };
  findings.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
  return {
    reportVersion: "1.0",
    generatedAt: inspectedAt,
    site: SITE_URL,
    mode: "read-only",
    summary: {
      findingCount: findings.length,
      p1: findings.filter(item => item.priority === "P1").length,
      p2: findings.filter(item => item.priority === "P2").length,
      p3: findings.filter(item => item.priority === "P3").length,
      overallStatus: findings.length ? "improvements_available" : "no_automated_issues_found"
    },
    findings,
    inspection: {
      h1Count,
      imageCount: images.length,
      imagesMissingAlt: missingAltCount,
      linkCount: links.length,
      linksWithoutAccessibleName: unnamedLinkCount,
      metaDescriptionPresent: Boolean(description)
    },
    limitations: [
      "This is a rule-based technical scan, not an AI or human design review.",
      "It checks the homepage HTML only; linked pages and visual rendering are not inspected.",
      "Recommendations are proposals. No repository or website files are modified."
    ],
    safety: { repositoryRead: false, repositoryWrite: false, siteWrite: false, aiAnalysis: false }
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

    if (url.pathname === "/health") {
      return json({ ok: true, service: "studio-people-intelligence", mode: "read-only-site-inspection", timestamp: new Date().toISOString() });
    }

    if (url.pathname === "/report") {
      try {
        const response = await fetch(SITE_URL, { method: "GET", redirect: "follow", headers: { Accept: "text/html" }, signal: AbortSignal.timeout(10000) });
        const contentType = response.headers.get("content-type") || "";
        if (!response.ok) return json({ ok: false, target: SITE_URL, httpStatus: response.status, error: "upstream_request_failed" }, 502);
        if (!contentType.includes("text/html")) return json({ ok: false, target: SITE_URL, contentType, error: "unexpected_content_type" }, 502);
        const html = await response.text();
        const inspectedAt = new Date().toISOString();
        return json({ ok: true, service: "studio-people-intelligence", mode: "read-only-improvement-report", ...buildImprovementReport(html, inspectedAt) });
      } catch (error) {
        return json({ ok: false, target: SITE_URL, error: "report_generation_failed", detail: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
    }

    if (url.pathname === "/inspect") {
      try {
        const response = await fetch(SITE_URL, { method: "GET", redirect: "follow", headers: { Accept: "text/html" }, signal: AbortSignal.timeout(10000) });
        const contentType = response.headers.get("content-type") || "";
        if (!response.ok) return json({ ok: false, target: SITE_URL, httpStatus: response.status, error: "upstream_request_failed" }, 502);
        if (!contentType.includes("text/html")) return json({ ok: false, target: SITE_URL, contentType, error: "unexpected_content_type" }, 502);

        const html = await response.text();
        const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const metaTags = collect(html, /<meta\b[^>]*>/gi, match => ({
          name: getAttr(match[0], "name"), property: getAttr(match[0], "property"), content: getAttr(match[0], "content")
        }));
        const description = metaTags.find(item => (item.name || "").toLowerCase() === "description")?.content || null;
        const languageMatch = html.match(/<html\b[^>]*\blang\s*=\s*["']?([^\s"' >]+)/i);
        const headings = collect(html, /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, match => ({ level: Number(match[1]), text: cleanText(match[2], 180) }));
        const links = collect(html, /<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi, match => ({
          text: cleanText(match[1], 100), href: getAttr(match[0], "href"),
          hasAccessibleName: Boolean(cleanText(match[1]) || getAttr(match[0], "aria-label") || getAttr(match[0], "title"))
        }));
        const images = collect(html, /<img\b[^>]*>/gi, match => {
          const src = getAttr(match[0], "src");
          return {
            alt: getAttr(match[0], "alt"),
            srcType: !src ? "missing" : src.startsWith("data:") ? "data-uri" : "url",
            srcPreview: src && !src.startsWith("data:") ? src.slice(0, 240) : null,
            srcLength: src ? src.length : 0,
            hasAlt: getAttr(match[0], "alt") !== null
          };
        });
        const stylesheets = collect(html, /<link\b[^>]*>/gi, match => (getAttr(match[0], "rel") || "").toLowerCase() === "stylesheet" ? getAttr(match[0], "href") : null).filter(Boolean);
        const h1Count = headings.filter(item => item.level === 1).length;
        const missingAltCount = images.filter(item => !item.hasAlt).length;
        const unnamedLinkCount = links.filter(item => !item.hasAccessibleName).length;
        const issues = [];
        if (!description) issues.push({ severity: "medium", code: "missing_meta_description", message: "descriptionメタ情報を確認してください。" });
        if (h1Count === 0) issues.push({ severity: "medium", code: "missing_h1", message: "ページ内にh1見出しがありません。" });
        if (h1Count > 1) issues.push({ severity: "low", code: "multiple_h1", message: "h1見出しが複数あります。構造を確認してください。" });
        if (missingAltCount) issues.push({ severity: "medium", code: "images_missing_alt", message: "alt属性がない画像があります。" });
        if (unnamedLinkCount) issues.push({ severity: "medium", code: "links_without_name", message: "リンク名を判別できないリンクがあります。" });

        return json({
          ok: true, service: "studio-people-intelligence", mode: "read-only-site-inspection", inspectedAt: new Date().toISOString(),
          site: {
            requestedUrl: SITE_URL, finalUrl: response.url || SITE_URL, httpStatus: response.status, contentType,
            language: languageMatch ? languageMatch[1] : null,
            encoding: {
              responseCharset: (contentType.match(/charset=([^;]+)/i) || [])[1] || null,
              htmlMetaCharset: (html.match(/<meta\b[^>]*charset\s*=\s*["']?([^\s"'/>]+)/i) || [])[1] || null
            },
            title: titleMatch ? cleanText(titleMatch[1]) : null,
            diagnostics: {
              expectedJapaneseTextPresent: html.includes("文房具を、"),
              expectedHeroTextPresent: html.includes("ちょっと深く。"),
              firstH1RawText: (html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1]?.slice(0, 300) || null,
              firstH1CodePoints: Array.from(cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1] || "", 180)).map(char => char.codePointAt(0)),
              firstH1UnicodeEscaped: Array.from(cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1] || "", 180)).map(char => "\\u{" + char.codePointAt(0).toString(16) + "}").join(""),
              firstH1Utf8Hex: Array.from(new TextEncoder().encode(cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1] || "", 180))).map(byte => byte.toString(16).padStart(2, "0")).join(" "),
              firstH1CleanText: (html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1] ? cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i) || [])[1], 180) : null,
              mojibakePatternPresent: /譁|縺|繧|蜈ｷ/.test(html),
              responseEtag: response.headers.get("etag"),
              responseLastModified: response.headers.get("last-modified"),
              responseCacheControl: response.headers.get("cache-control")
            },
            description: description ? cleanText(description) : null, htmlBytes: new TextEncoder().encode(html).length,
            counts: { headings: countMatches(html, /<h[1-6]\b/gi), links: countMatches(html, /<a\b/gi), images: countMatches(html, /<img\b/gi), forms: countMatches(html, /<form\b/gi), scripts: countMatches(html, /<script\b/gi), stylesheets: stylesheets.length }
          },
          details: { headings, links, images, meta: metaTags.slice(0, MAX_ITEMS), stylesheets },
          checks: { h1Count, missingAltCount, unnamedLinkCount, issueCount: issues.length, issues },
          safety: { repositoryRead: false, repositoryWrite: false, siteWrite: false, aiAnalysis: false, note: "Only the public homepage HTML was fetched. No site or repository files were changed." }
        });
      } catch (error) {
        return json({ ok: false, target: SITE_URL, error: "site_fetch_failed", detail: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
    }

    return json({ service: "studio-people-intelligence", status: "running", endpoints: ["/health", "/inspect", "/report"], message: "Read-only inspection is available at /inspect; prioritized improvement reports are available at /report." });
  }
};
