document.addEventListener("DOMContentLoaded", function () {

  /* =================================
     UNIVERSAL SIDEBAR
  ================================= */

  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("menuBtn");

  if (sidebar && menuBtn) {

    function updateMenuState() {
      const isMobile = window.innerWidth <= 900;

      const isOpen = isMobile
        ? sidebar.classList.contains("open")
        : !document.body.classList.contains("sidebar-collapsed");

      menuBtn.setAttribute("aria-expanded", String(isOpen));
    }

    menuBtn.addEventListener("click", function () {

      if (window.innerWidth <= 900) {
        sidebar.classList.toggle("open");
      } else {
        document.body.classList.toggle("sidebar-collapsed");
      }

      updateMenuState();
    });

    sidebar.querySelectorAll(".nav-link").forEach(function (link) {

      link.addEventListener("click", function () {

        if (window.innerWidth <= 900) {
          sidebar.classList.remove("open");
          updateMenuState();
        }

      });

    });

    /* Automatically highlight the current page */

    let currentPage = window.location.pathname
      .split("/")
      .pop()
      .toLowerCase();

    if (!currentPage) {
      currentPage = "index.html";
    }

    sidebar.querySelectorAll(".nav-link").forEach(function (link) {

      const linkPage = link.getAttribute("href")
        .split("/")
        .pop()
        .toLowerCase();

      link.classList.remove("active");
      link.removeAttribute("aria-current");

      if (linkPage === currentPage) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      }

    });

    updateMenuState();

    window.addEventListener("resize", function () {
      sidebar.classList.remove("open");
      document.body.classList.remove("sidebar-collapsed");
      updateMenuState();
    });

  }


  /* =================================
     PROPERTY FILTERING
     Only runs when elements exist
  ================================= */

  const grid = document.getElementById("propertyGrid");
  const search = document.getElementById("search");
  const typeFilter = document.getElementById("typeFilter");
  const noResults = document.getElementById("noResults");

  const properties = [
    {name:"Modern Family Residence",type:"house",location:"Tacloban City, Leyte",price:"₱ 4,850,000",details:"3 Bedrooms • 2 Bathrooms • Residential"},
    {name:"Prime Residential Lot",type:"lot",location:"Palo, Leyte",price:"₱ 2,400,000",details:"300 sqm • Road Access • Residential"},
    {name:"City Condo Investment",type:"condo",location:"Metro Manila",price:"₱ 6,900,000",details:"2 Bedrooms • Amenities • Investment"},
    {name:"Commercial Property",type:"commercial",location:"Tacloban City, Leyte",price:"₱ 12,500,000",details:"Prime Location • Commercial • High Visibility"},
    {name:"Elegant Suburban Home",type:"house",location:"Ormoc City, Leyte",price:"₱ 7,250,000",details:"4 Bedrooms • 3 Bathrooms • Garage"},
    {name:"Estate Development Lot",type:"lot",location:"Eastern Visayas",price:"₱ 3,800,000",details:"500 sqm • Corner Lot • Development Potential"}
  ];

  if (grid && search && typeFilter && noResults) {

    function renderProperties() {

      const q = search.value.toLowerCase().trim();
      const type = typeFilter.value;

      const matches = properties.filter(p =>
        (type === "all" || p.type === type) &&
        [p.name,p.location,p.details,p.type]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );

      grid.innerHTML = matches.map(p => `
        <article class="property-card">
          <div class="property-img">PROPERTY PHOTO</div>
          <div class="property-body">
            <div class="tag">${p.type.toUpperCase()}</div>
            <h3>${p.name}</h3>
            <div class="location">📍 ${p.location}</div>
            <div class="price">${p.price}</div>
            <div class="details">${p.details}</div>
          </div>
        </article>
      `).join("");

      noResults.hidden = matches.length !== 0;
    }

    search.addEventListener("input", renderProperties);
    typeFilter.addEventListener("change", renderProperties);

    renderProperties();
  }


  /* =================================
     CONTACT FORM
  ================================= */

  const contactForm = document.getElementById("contactForm");
  const formMessage = document.getElementById("formMessage");

  if (contactForm && formMessage) {

    contactForm.addEventListener("submit", function (e) {

      e.preventDefault();

      formMessage.textContent =
        "Thank you! Your inquiry is ready to be connected to your email service.";

      contactForm.reset();

    });

  }

});
