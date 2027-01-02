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
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function buildImprovementReport(html, inspectedAt) {
  const descriptionMatch = html.match(/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])[^>]*>/i);
  const description = descriptionMatch ? getAttr(descriptionMatch[0], "content") : null;
  const headings = collect(html, /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, match => ({ level: Number(match[1]), text: cleanText(match[2], 180) }));
  const images = collect(html, /<img\b[^>]*>/gi, match => ({ hasAlt: getAttr(match[0], "alt") !== null }));
  const links = collect(html, /<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi, match => ({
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

function inspectPage(html, pageUrl, status) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const descriptionMatch = html.match(/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])[^>]*>/i);
  const headings = collect(html, /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, match => ({ level: Number(match[1]), text: cleanText(match[2], 120) }));
  const images = collect(html, /<img\b[^>]*>/gi, match => ({ alt: getAttr(match[0], "alt"), hasAlt: getAttr(match[0], "alt") !== null }));
  const links = collect(html, /<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi, match => ({
    text: cleanText(match[1], 80),
    href: getAttr(match[0], "href"),
    hasAccessibleName: Boolean(cleanText(match[1]) || getAttr(match[0], "aria-label") || getAttr(match[0], "title"))
  }));
  return {
    url: pageUrl,
    httpStatus: status,
    title: titleMatch ? cleanText(titleMatch[1], 160) : null,
    metaDescriptionPresent: Boolean(descriptionMatch && getAttr(descriptionMatch[0], "content")),
    h1Count: headings.filter(item => item.level === 1).length,
    headings,
    imageCount: images.length,
    imagesMissingAlt: images.filter(item => !item.hasAlt).length,
    linkCount: links.length,
    linksWithoutAccessibleName: links.filter(item => !item.hasAccessibleName).length,
    internalLinks: links.map(item => item.href).filter(Boolean)
  };
}


function dashboardHtml() {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>STUDIO PEOPLE INTELLIGENCE</title>
<style>
:root{color-scheme:dark}body{margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#101b2b;color:#eef4fb}
main{max-width:720px;margin:32px auto}h1{font-size:24px}p{line-height:1.7;color:#c4d2e2}
section{background:#1a2a40;border:1px solid #38506b;border-radius:14px;padding:18px;margin:18px 0}
label{display:block;margin-bottom:8px}input{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;border:1px solid #607b98;background:#0d1725;color:white}
button{margin:12px 8px 0 0;padding:11px 16px;border:0;border-radius:8px;background:#d8b66c;color:#182437;font-weight:700}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0b1420;padding:14px;border-radius:8px;min-height:60px}
.small{font-size:13px;color:#aebfd1}
</style>
</head>
<body><main>
<h1>STUDIO PEOPLE INTELLIGENCE</h1>
<p>サイト診断の保存と履歴確認を行います。サイト本体やGitHubのファイルは変更しません。</p>
<section>
<label for="secret">CRON_SECRET</label>
<input id="secret" type="password" autocomplete="off" placeholder="Cloudflareに登録したSecret">
<p class="small">入力したSecretはこの画面内でのみ使用し、保存しません。チャットには送らないでください。</p>
<button id="save" type="button">診断して履歴に保存</button>
<button id="history" type="button">履歴を更新</button>
</section>
<section><strong>実行結果</strong><pre id="result">待機中</pre></section>
<script>
const secret=document.getElementById("secret");
const result=document.getElementById("result");
const save=document.getElementById("save");
const historyButton=document.getElementById("history");
save.addEventListener("click",async()=>{
 const value=secret.value.trim();
 if(!value){result.textContent="CRON_SECRETを入力してください。";return;}
 save.disabled=true;result.textContent="診断を実行中...";
 try{
  const response=await fetch("/snapshot",{method:"POST",headers:{Authorization:"Bearer "+value}});
  const data=await response.json();
  result.textContent=JSON.stringify(data,null,2);
  if(response.ok) await loadHistory();
 }catch(error){result.textContent="通信エラー: "+error.message;}
 finally{save.disabled=false;}
});
async function loadHistory(){
 historyButton.disabled=true;
 try{
  const response=await fetch("/history",{cache:"no-store"});
  const data=await response.json();
  result.textContent=JSON.stringify(data,null,2);
 }catch(error){result.textContent="履歴取得エラー: "+error.message;}
 finally{historyButton.disabled=false;}
}
historyButton.addEventListener("click",loadHistory);
</script>
</main></body></html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/dashboard") {
      if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
      return new Response(dashboardHtml(), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "X-Frame-Options": "DENY"
        }
      });
    }

    if (url.pathname === "/snapshot") {
      if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
      if (!env?.CRON_SECRET) return json({ ok: false, error: "cron_secret_not_configured" }, 503);
      if (request.headers.get("Authorization") !== `Bearer ${env.CRON_SECRET}`) {
        return json({ ok: false, error: "unauthorized" }, 401);
      }
      if (!env.REPORTS_KV) return json({ ok: false, error: "reports_kv_not_configured" }, 503);
      try {
        const crawlResponse = await fetch(new URL("/crawl", url.origin), {
          method: "GET",
          headers: { Accept: "application/json" }
        });
        const report = await crawlResponse.json();
        if (!crawlResponse.ok || !report.ok) {
          return json({ ok: false, error: "crawl_failed", detail: report }, 502);
        }
        const generatedAt = report.generatedAt || new Date().toISOString();
        const key = `snapshot:${Date.now().toString().padStart(13, "0")}`;
        const snapshot = {
          snapshotId: key,
          generatedAt,
          pagesInspected: report.pagesInspected,
          summary: report.summary,
          findings: report.findings,
          pages: report.pages
        };
        await env.REPORTS_KV.put(key, JSON.stringify(snapshot), { expirationTtl: 7776000 });
        return json({
          ok: true,
          service: "studio-people-intelligence",
          mode: "report-snapshot-saved",
          snapshotId: key,
          generatedAt,
          retentionDays: 90,
          summary: report.summary
        });
      } catch (error) {
        return json({ ok: false, error: "snapshot_failed", detail: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
    }

    if (url.pathname === "/history") {
      if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
      if (!env?.REPORTS_KV) return json({ ok: false, error: "reports_kv_not_configured" }, 503);
      try {
        const listed = await env.REPORTS_KV.list({ prefix: "snapshot:", limit: 30 });
        const keys = listed.keys.sort((a, b) => b.name.localeCompare(a.name));
        const snapshots = [];
        for (const item of keys) {
          const snapshot = await env.REPORTS_KV.get(item.name, "json");
          if (snapshot) snapshots.push(snapshot);
        }
        return json({
          ok: true,
          service: "studio-people-intelligence",
          mode: "report-history",
          count: snapshots.length,
          retentionDays: 90,
          snapshots
        });
      } catch (error) {
        return json({ ok: false, error: "history_read_failed", detail: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
    }

    if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

    if (url.pathname === "/health") {
      return json({ ok: true, service: "studio-people-intelligence", mode: "read-only-site-inspection", timestamp: new Date().toISOString() });
    }

    if (url.pathname === "/crawl") {
      try {
        const root = new URL(SITE_URL);
        const homeResponse = await fetch(root.toString(), {
          method: "GET", redirect: "manual", headers: { Accept: "text/html" }, signal: AbortSignal.timeout(10000)
        });
        const homeType = homeResponse.headers.get("content-type") || "";
        if (!homeResponse.ok || !homeType.includes("text/html")) {
          return json({ ok: false, target: root.toString(), httpStatus: homeResponse.status, error: "homepage_fetch_failed" }, 502);
        }
        const homeHtml = await homeResponse.text();
        const discovered = collect(homeHtml, /<a\b[^>]*>/gi, match => getAttr(match[0], "href"))
          .filter(Boolean)
          .map(href => {
            try {
              const target = new URL(href, root);
              if (target.origin !== root.origin || !["http:", "https:"].includes(target.protocol)) return null;
              target.hash = "";
              target.search = "";
              // GitHub Pages serves "/" and "/index.html" as the same homepage.
              if (target.pathname === "/index.html") target.pathname = "/";
              return target.toString();
            } catch { return null; }
          })
          .filter(Boolean);
        const targets = [...new Set([root.toString(), ...discovered])].slice(0, 12);
        const pages = [];
        for (const target of targets) {
          try {
            const response = target === root.toString() ? homeResponse : await fetch(target, {
              method: "GET", redirect: "manual", headers: { Accept: "text/html" }, signal: AbortSignal.timeout(8000)
            });
            const type = response.headers.get("content-type") || "";
            if (!response.ok || !type.includes("text/html")) {
              pages.push({ url: target, httpStatus: response.status, error: !response.ok ? "http_error" : "not_html" });
              continue;
            }
            const html = target === root.toString() ? homeHtml : await response.text();
            pages.push(inspectPage(html, target, response.status));
          } catch (error) {
            pages.push({ url: target, error: error instanceof Error ? error.message : "fetch_failed" });
          }
        }
        const findings = [];
        for (const page of pages) {
          if (page.error) findings.push({
            id: "CRAWL-HTTP",
            priority: "P2",
            url: page.url,
            title: "Page could not be inspected",
            evidence: page.error,
            recommendation: "Check that the internal link is valid and that the page responds with HTML."
          });
          if (page.httpStatus === 200 && !page.metaDescriptionPresent) findings.push({
            id: "SEO-DESC",
            priority: "P2",
            url: page.url,
            title: "Meta description is missing",
            evidence: "No non-empty meta description was detected.",
            recommendation: "Add a concise, page-specific description that accurately summarizes this page."
          });
          if (page.httpStatus === 200 && page.h1Count === 0) findings.push({
            id: "STRUCT-H1",
            priority: "P2",
            url: page.url,
            title: "No H1 heading found",
            evidence: "No H1 element was detected.",
            recommendation: "Review the page heading hierarchy and add a primary heading if appropriate."
          });
          if (page.httpStatus === 200 && page.imagesMissingAlt > 0) findings.push({
            id: "A11Y-ALT",
            priority: "P2",
            url: page.url,
            title: "Images without alt attributes",
            evidence: `${page.imagesMissingAlt} of ${page.imageCount} images lack an alt attribute.`,
            recommendation: "Add meaningful alt text to informative images; use empty alt text for decorative images."
          });
          if (page.httpStatus === 200 && page.linksWithoutAccessibleName > 0) findings.push({
            id: "A11Y-LINK",
            priority: "P2",
            url: page.url,
            title: "Links without accessible names",
            evidence: `${page.linksWithoutAccessibleName} of ${page.linkCount} links lack a detectable accessible name.`,
            recommendation: "Give each link a concise accessible name."
          });
        }
        return json({
          ok: true,
          service: "studio-people-intelligence",
          mode: "read-only-multi-page-crawl",
          generatedAt: new Date().toISOString(),
          pagesInspected: pages.length,
          pageLimit: 12,
          scope: "Homepage and up to 11 unique same-origin links found on the homepage. No recursive crawling.",
          summary: {
            pagesOk: pages.filter(page => page.httpStatus === 200 && !page.error).length,
            pagesWithErrors: pages.filter(page => Boolean(page.error) || (page.httpStatus && page.httpStatus >= 400)).length,
            findingCount: findings.length
          },
          pages: pages.map(({ internalLinks, ...page }) => page),
          findings,
          safety: { repositoryRead: false, repositoryWrite: false, siteWrite: false, aiAnalysis: false }
        });
      } catch (error) {
        return json({ ok: false, error: "crawl_failed", detail: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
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

    return json({ service: "studio-people-intelligence", status: "running", endpoints: ["/health", "/inspect", "/report", "/crawl", "/snapshot", "/history"], message: "Read-only inspection: /inspect; improvement report: /report; same-origin page crawl: /crawl; authenticated report snapshot: POST /snapshot; report history: /history." });
  }
};
