const telegramUrl = "https://t.me/thinkersacademy9upto12";
const currentPage = window.location.pathname.split("/").pop() || "index.html";

const navigation = [
  ["index.html", "Home"],
  ["about.html", "About"],
  ["academics.html", "Academics"],
  ["admissions.html", "Admissions"],
  ["news-events.html", "News & Events"],
  ["gallery.html", "Gallery"],
  ["contact.html", "Contact"],
  ["principal-login.html", "Principal Login"],
  ["portal.html", "School Portal"]
];

const logoMarkup = '<img class="brand-logo" src="images/logo.jpg" alt="Thinkers Academy logo">';

const header = `
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <div class="container nav-wrap">
      <a class="brand" href="index.html" aria-label="Thinkers Academy home">
        ${logoMarkup}
        <span class="brand-copy"><strong>Thinkers Academy</strong><span>Think to Lead</span></span>
      </a>
      <button class="menu-toggle" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="primary-navigation">
        <span></span><span></span><span></span>
      </button>
      <nav class="nav-links" id="primary-navigation" aria-label="Main navigation">
        ${navigation.map(([href, label]) => `<a href="${href}"${currentPage === href ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
        <a class="nav-telegram" href="${telegramUrl}" target="_blank" rel="noopener noreferrer">Telegram ↗</a>
      </nav>
    </div>
  </header>`;

const footer = `
  <footer class="site-footer">
    <div class="container footer-main">
      <div class="footer-about">
        <a class="brand footer-brand" href="index.html" aria-label="Thinkers Academy home">
          ${logoMarkup}
          <span class="brand-copy"><strong>Thinkers Academy</strong><span>Think to Lead</span></span>
        </a>
        <p>A high school for Grades 9–12, following the Ethiopian National Curriculum.</p>
      </div>
      <div>
        <h2 class="footer-title">Explore</h2>
        <nav class="footer-links" aria-label="Footer navigation">
          ${navigation.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}
        </nav>
      </div>
      <div class="footer-contact">
        <h2 class="footer-title">Find us</h2>
        <p>Tulu Dimtu, Alem Bank<br>Addis Ababa, Ethiopia</p>
        <a href="${telegramUrl}" target="_blank" rel="noopener noreferrer">Visit our Telegram channel ↗</a>
      </div>
    </div>
    <div class="container footer-bottom">
      <p>© <span data-current-year></span> Thinkers Academy. All rights reserved.</p>
      <p>Founded 2019 E.C.</p>
    </div>
  </footer>`;

document.querySelector("[data-site-header]")?.insertAdjacentHTML("beforebegin", header);
document.querySelector("[data-site-header]")?.remove();
document.querySelector("[data-site-footer]")?.insertAdjacentHTML("beforebegin", footer);
document.querySelector("[data-site-footer]")?.remove();
document.querySelectorAll("[data-current-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

document.querySelectorAll(".brand-logo").forEach((logo) => {
  logo.addEventListener("error", () => {
    const placeholder = document.createElement("span");
    placeholder.className = "brand-logo-fallback";
    placeholder.textContent = "Add images/logo.jpg";
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", "Logo placeholder. Add images/logo.jpg.");
    logo.replaceWith(placeholder);
  }, { once: true });
});

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
menuToggle?.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Open navigation menu" : "Close navigation menu");
  navLinks?.classList.toggle("is-open", !isOpen);
});
navLinks?.addEventListener("click", (event) => {
  if (event.target instanceof HTMLAnchorElement && !event.target.classList.contains("nav-telegram")) {
    navLinks.classList.remove("is-open");
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation menu");
  }
});

const revealElements = document.querySelectorAll("main section:not(.hero):not(.page-hero) .container > *, main section:not(.hero):not(.page-hero) .container");
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  revealElements.forEach((element) => {
    element.setAttribute("data-reveal", "");
    observer.observe(element);
  });
}

const galleryDialog = document.querySelector(".gallery-dialog");
const galleryCaption = galleryDialog?.querySelector(".dialog-caption");
document.querySelectorAll(".gallery-item").forEach((item) => {
  item.addEventListener("click", () => {
    if (!galleryDialog || !galleryCaption) return;
    galleryCaption.textContent = item.getAttribute("data-gallery-title") || "Photo placeholder";
    galleryDialog.showModal();
  });
});
galleryDialog?.querySelector(".dialog-close")?.addEventListener("click", () => galleryDialog.close());
galleryDialog?.addEventListener("click", (event) => {
  if (event.target === galleryDialog) galleryDialog.close();
});
