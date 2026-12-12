(function () {
  "use strict";
  const products = [
    { id:"kurutoga-dive", article:"3.html", articleTitle:"クルトガダイブに新色登場⁉︎", category:"mechanical-pencil.html", maker:"MITSUBISHI", catalogName:"DIVE", name:"KURUTOGA DIVE", makerLabel:"三菱鉛筆" },
    { id:"uni-ball-one-3", article:"21.html", articleTitle:"11月27日の文房具ニュース", category:"ball-point-pen.html", maker:"MITSUBISHI", catalogName:"uni-ball one 3", name:"uni-ball one 3", makerLabel:"三菱鉛筆" },
    { id:"pilot-s20", article:"29.html", articleTitle:"12月9日の文房具ニュース", category:"mechanical-pencil.html", maker:"PILOT", catalogName:"S20", name:"S20", makerLabel:"PILOT" },
    { id:"staedtler-hexagonal", article:"31.html", articleTitle:"12月11日の文房具ニュース", category:"mechanical-pencil.html", maker:"STAEDTLER", catalogName:"Hexagonal", name:"ヘキサゴナル 925 77", makerLabel:"STAEDTLER" }
  ];
  const byId = {};
  products.forEach(function (p) { byId[p.id] = p; });
  function norm(v) { return String(v || "").replace(/\s+/g, " ").trim().toLowerCase(); }

  function addStyles() {
    if (document.getElementById("sp-relations-styles")) return;
    const style = document.createElement("style");
    style.id = "sp-relations-styles";
    style.textContent = [
      ".sp-related-products,.sp-related-articles{margin:36px 0;padding:24px;border:1px solid rgba(66,103,145,.22);background:rgba(66,103,145,.035)}",
      ".sp-related-heading{margin:0 0 16px;color:#426791;font-size:12px;font-weight:700;letter-spacing:.16em}",
      ".sp-related-list{display:grid;gap:10px}",
      ".sp-related-link{display:flex;min-height:48px;align-items:center;justify-content:space-between;gap:16px;padding:13px 16px;border:1px solid rgba(66,103,145,.18);background:#fff;color:inherit;text-decoration:none;transition:border-color .2s ease,transform .2s ease}",
      ".sp-related-link:hover{border-color:#426791;transform:translateY(-1px)}",
      ".sp-related-name{display:block;font-weight:600}",
      ".sp-related-maker{display:block;margin-top:4px;color:#687789;font-size:11px;letter-spacing:.08em}",
      ".sp-related-arrow{flex:0 0 auto;color:#426791;font-size:18px}",
      "@media(max-width:600px){.sp-related-products,.sp-related-articles{margin:28px 0;padding:18px 14px}.sp-related-link{min-height:52px;padding:12px}}",
      "@media(prefers-reduced-motion:reduce){.sp-related-link{transition:none}.sp-related-link:hover{transform:none}}"
    ].join("");
    document.head.appendChild(style);
  }

  function makeSection(className, heading) {
    const section = document.createElement("section");
    section.className = className;
    const title = document.createElement("h2");
    title.className = "sp-related-heading";
    title.textContent = heading;
    const list = document.createElement("div");
    list.className = "sp-related-list";
    section.append(title, list);
    return { section:section, list:list };
  }

  function renderArticleProducts() {
    const article = document.querySelector("main .articles article");
    if (!article) return;
    const file = location.pathname.split("/").pop();
    const matches = products.filter(function (p) { return p.article === file; });
    if (!matches.length || document.querySelector(".sp-related-products")) return;
    const block = makeSection("sp-related-products", "掲載製品");
    matches.forEach(function (p) {
      const link = document.createElement("a");
      link.className = "sp-related-link";
      link.href = p.category + "?product=" + encodeURIComponent(p.id);
      const text = document.createElement("span");
      const name = document.createElement("span");
      name.className = "sp-related-name";
      name.textContent = p.name;
      const maker = document.createElement("span");
      maker.className = "sp-related-maker";
      maker.textContent = p.makerLabel;
      text.append(name, maker);
      const arrow = document.createElement("span");
      arrow.className = "sp-related-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      link.append(text, arrow);
      block.list.appendChild(link);
    });
    const articles = document.querySelector("main .articles");
    if (articles) articles.insertAdjacentElement("afterend", block.section);
  }

  function findCard(product) {
    const sections = document.querySelectorAll(".series-section");
    for (const section of sections) {
      const makerNode = section.querySelector(".series-maker");
      const maker = norm(makerNode ? makerNode.textContent : "");
      if (maker !== norm(product.maker)) continue;
      const cards = section.querySelectorAll(".stationery-card");
      for (const card of cards) {
        const nameNode = card.querySelector(".stationery-card-name");
        const name = norm(nameNode ? nameNode.textContent : "");
        if (name === norm(product.catalogName)) {
          card.dataset.spProductId = product.id;
          return card;
        }
      }
    }
    return null;
  }

  function initCatalog() {
    const panel = document.getElementById("productDetailPanel");
    const content = panel && panel.querySelector(".product-detail-content");
    const closeButton = document.getElementById("productDetailClose");
    const backButton = document.getElementById("productDetailBack");
    if (!panel || !content || !closeButton || !backButton) return;
    let activeId = null;
    products.forEach(findCard);

    function clearQuery() {
      const url = new URL(location.href);
      if (url.searchParams.has("product")) {
        url.searchParams.delete("product");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
      }
    }

    function renderRelated() {
      const old = content.querySelector(".sp-related-articles");
      if (old) old.remove();
      const p = byId[activeId];
      if (!p || panel.hidden || !panel.classList.contains("is-visible")) return;
      const block = makeSection("sp-related-articles", "関連記事");
      const link = document.createElement("a");
      link.className = "sp-related-link";
      link.href = p.article;
      const text = document.createElement("span");
      const name = document.createElement("span");
      name.className = "sp-related-name";
      name.textContent = p.articleTitle;
      const sub = document.createElement("span");
      sub.className = "sp-related-maker";
      sub.textContent = "掲載記事を読む";
      text.append(name, sub);
      const arrow = document.createElement("span");
      arrow.className = "sp-related-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      link.append(text, arrow);
      block.list.appendChild(link);
      content.insertBefore(block.section, backButton);
    }

    document.addEventListener("click", function (event) {
      const target = event.target;
      const link = target && target.closest ? target.closest(".stationery-card-link") : null;
      if (!link) return;
      const card = link.closest(".stationery-card");
      const id = card && card.dataset.spProductId;
      if (!id) return;
      activeId = id;
      const url = new URL(location.href);
      if (url.searchParams.get("product") !== id) {
        url.searchParams.set("product", id);
        history.pushState({ spProduct:id }, "", url.pathname + url.search + url.hash);
      }
    }, true);

    const observer = new MutationObserver(function () {
      if (!panel.hidden && panel.classList.contains("is-visible")) {
        renderRelated();
      } else if (panel.hidden) {
        const old = content.querySelector(".sp-related-articles");
        if (old) old.remove();
        if (activeId) {
          clearQuery();
          activeId = null;
        }
      }
    });
    observer.observe(panel, { attributes:true, attributeFilter:["class","hidden"] });

    function openRequested(id) {
      const p = byId[id];
      if (!p) return;
      const card = findCard(p);
      const link = card && card.querySelector(".stationery-card-link");
      if (!link) return;
      activeId = id;
      link.click();
    }

    window.addEventListener("popstate", function () {
      const requested = new URL(location.href).searchParams.get("product");
      if (!requested && !panel.hidden) {
        closeButton.click();
      } else if (requested && panel.hidden) {
        openRequested(requested);
      }
    });

    const requested = new URL(location.href).searchParams.get("product");
    if (requested) openRequested(requested);
  }

  function init() {
    addStyles();
    renderArticleProducts();
    initCatalog();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once:true });
  } else {
    init();
  }
})();